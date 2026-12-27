"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import {
  sky,
  type Adjustment,
  type Camera,
  type DirectorShot,
  type SceneNode,
} from "@/lib/director";

export type ViewHandle = {
  capture: () => string;
  camera: () => Camera;
  reset: () => void;
};
type Props = {
  nodes: SceneNode[];
  shot: DirectorShot;
  progress: number;
  selected: string;
  onSelect: (id: string) => void;
  onEdit: (adjustment: Adjustment) => void;
  tool: "orbit" | "translate" | "rotate" | "scale";
  guides: boolean;
  aspect: number;
};

const lighting = {
  ember: {
    fill: 0xb5c8ff,
    key: 0xffc08b,
    rim: 0xff5517,
    sun: [-4, 6, 3],
    fog: 0.055,
    strength: 2.6,
  },
  daylight: {
    fill: 0xd7e9ff,
    key: 0xffefcf,
    rim: 0x9fe5ff,
    sun: [-4, 7, 3],
    fog: 0.025,
    strength: 3.2,
  },
  moonlight: {
    fill: 0x7796d6,
    key: 0x9cc6ff,
    rim: 0xa2c7ff,
    sun: [5, 8, 2],
    fog: 0.046,
    strength: 2.1,
  },
  sunset: {
    fill: 0xdfcdfc,
    key: 0xffb169,
    rim: 0xff704a,
    sun: [6, 4, 1],
    fog: 0.038,
    strength: 3.5,
  },
};

type Triple = [number, number, number];
const vec = (v: Triple) => new T.Vector3(...v);
const ease = (t: number) => t * t * (3 - 2 * t);
const round = (x: number) => Math.round(x * 10000) / 10000;
function tuple(x: number, y: number, z: number): Triple {
  return [round(x), round(y), round(z)];
}

// Keep these joint channels in sync with scripts/previz/director.py.
const ramp = (t: number, a: number, b: number) =>
  ease(T.MathUtils.clamp((t - a) / (b - a), 0, 1));
function hammerLift(t: number) {
  const phase = T.MathUtils.euclideanModulo(t - 0.1125, 0.5);
  const rebound =
    0.24 * ramp(phase, 0.012, 0.064) - 0.09 * ramp(phase, 0.064, 0.103);
  return (
    (rebound + 0.85 * ramp(phase, 0.103, 0.34)) * (1 - ramp(phase, 0.395, 0.49))
  );
}
function animateActor(
  objects: Map<string, T.Group>,
  index: number,
  shot: DirectorShot,
  t: number,
) {
  const id = "actor-" + index;
  const { action } = shot;
  const seconds = (t * (Math.max(1, Math.round(shot.duration * 12)) - 1)) / 12;
  const actor = objects.get(id);
  if (!actor) return;
  const u = ease(t);
  const first = index === 0;
  const offset = (part: string, x: number, y = 0, z = 0) => {
    const joint = objects.get(part === "hammer" ? part : id + part);
    if (!joint) return;
    joint.rotation.x += x;
    joint.rotation.y += y;
    joint.rotation.z += z;
  };
  offset("-head", 0.03 * Math.sin(2 * seconds + index));
  if (action === "walk") {
    const step = Math.sin(2 * Math.PI * u);
    actor.position.z += 1.2 * u;
    actor.position.y += 0.04 * Math.abs(step);
    offset("-leftLeg", 0.33 * step);
    offset("-rightLeg", -0.33 * step);
    offset("-leftArm", -0.39 * step);
    offset("-rightArm", 0.39 * step);
  } else if (action === "turn") {
    const recoil = ramp(t, 0.49, 0.56) - 0.76 * ramp(t, 0.56, 0.82);
    actor.position.x += 0.024 * recoil;
    actor.position.z -= 0.076 * recoil;
    offset("", -0.089 * recoil, 1.25 * u);
    offset("-head", -0.072 * recoil);
  } else if (action === "reach" && shot.actors === 2) {
    const a = ramp(t, 0.06 + 0.09 * index, 0.57) - 0.65 * ramp(t, 0.7, 0.99);
    const arm = first ? "-left" : "-right";
    actor.position.x += (first ? 0.1 : -0.1) * a;
    actor.position.z += 0.23 * a;
    offset("-head", 0.24 * (ramp(t, 0, 0.33) - 0.45 * ramp(t, 0.76, 1)));
    offset("", (first ? 0.195 : 0.183) * a, 0, (first ? -0.035 : 0.023) * a);
    offset(
      arm + "Arm",
      (first ? -0.754 : -0.608) * a,
      (first ? 0.427 : -0.435) * a,
      (first ? 0.134 : -0.204) * a,
    );
    offset(arm + "Forearm", (first ? -0.466 : -0.481) * a);
  } else if (action === "reach") {
    offset("-rightArm", -1.3 * u);
    offset("-head", 0.18 * u);
  } else if (action === "talk") {
    offset("-head", 0.12 * Math.sin(7 * seconds + index));
    offset("-leftArm", -0.5 - 0.32 * Math.sin(4 * seconds));
  } else if (action === "strike") {
    const lift = hammerLift(t);
    offset("-head", 0.29 - 0.2 * lift);
    offset("-rightArm", -0.46041 - 1.36 * lift, 0, 0.11419 - 0.18 * lift);
    offset("-rightForearm", -0.78571 + 0.1 * lift);
    offset("-leftArm", -0.38 + 0.22 * lift);
    if (first) offset("hammer", 0.31929 + 0.32 * lift, 0, -0.08);
  }
}

// Keep a transform hierarchy for editing and animation. Only the small set of
// material/geometry batches is drawn, even for sets with hundreds of pieces.
function createStage(canvas: HTMLCanvasElement, initial: Props) {
  let props = initial;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, props.aspect, 0.025, 200);
  const gizmo = new TransformControls(camera, canvas);
  const helper = gizmo.getHelper();
  gizmo.size = 0.76;
  const orbit = new OrbitControls(camera, canvas);
  orbit.minDistance = 0.04;
  orbit.maxDistance = 70;
  orbit.maxPolarAngle = Math.PI * 0.99;
  const rig = new T.Group();
  const box = new T.Box3Helper(new T.Box3(), 0xffc657);
  const key = new T.DirectionalLight();
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -7,
    right: 7,
    bottom: -7,
    top: 7,
    near: 0.1,
    far: 36,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.00025;
  const rim = new T.DirectionalLight();
  rim.position.set(1, 3, -6);
  const fill = new T.HemisphereLight(0xffffff, 0x927969, 1.35);
  const practical = new T.PointLight(0xff8238, 0, 9);
  scene.add(rig, helper, box, fill, key, key.target, rim, practical);

  // A sky dome avoids a hard horizon when the director orbits above the set.
  const dome = new T.Mesh(
    new T.SphereGeometry(110, 24, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        horizon: { value: new T.Color() },
        zenith: { value: new T.Color() },
      },
      vertexShader: `
      varying float up;
      void main(){
        up = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      uniform vec3 zenith;
      uniform vec3 horizon;
      varying float up;
      void main(){
        gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.1,.68,up)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  scene.add(dome);

  // At this scale a directional shadow map alone leaves a gap at the feet.
  // Ground the cast and the main prop with one instanced contact pass.
  const contact = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 offset;
        void main(){
          offset=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 offset;
        void main(){
          float strength=max(0.,1.-dot(offset,offset));
          gl_FragColor=vec4(.02,.015,.04,.68*strength*strength);
        }`,
    }),
    8,
  );
  contact.frustumCulled = false;
  scene.add(contact);
  const contactPose = new T.Object3D();
  function ground(id: string, width: number, depth: number) {
    const obj = objects.get(id);
    if (!obj || obj.position.y > 0.22 || obj.position.y < -0.12) return;
    contactPose.position.set(obj.position.x, 0.008, obj.position.z);
    contactPose.rotation.y = obj.rotation.y;
    contactPose.scale.set(obj.scale.x * width, 1, obj.scale.z * depth);
    contactPose.updateMatrix();
    contact.setMatrixAt(contact.count++, contactPose.matrix);
  }

  const specks = new Float32Array(170 * 3);
  const random = (i: number) =>
    T.MathUtils.euclideanModulo(Math.sin(27 * i + 2) * 6438, 1);
  for (let i = 0; i < specks.length; i += 3) {
    specks[i] = (random(i) - 0.5) * 12;
    specks[i + 1] = random(i + 1) * 6;
    specks[i + 2] = random(i + 2) * 9 - 6;
  }
  const particles = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      size: 0.017,
      transparent: true,
      opacity: 0.58,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  particles.geometry.setAttribute("position", new T.BufferAttribute(specks, 3));
  scene.add(particles);
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.5),
    new T.MeshBasicMaterial({ toneMapped: false }),
    88,
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const sparkPose = new T.Object3D();
  const sparkColor = ["#ff8124", "#ffd468", "#fff8c6"].map(
    (c) => new T.Color(c),
  );
  const vertical = new T.Vector3(0, 1, 0);
  const velocity = new T.Vector3();
  function impactSparks() {
    sparks.count = 0;
    const anvil = objects.get("prop");
    if (!anvil || !objects.has("hammer") || props.shot.action !== "strike")
      return;
    for (const hit of [0.1125, 0.6125]) {
      const age = (props.progress - hit) * props.shot.duration;
      if (age < 0 || age > 0.42) continue;
      for (let i = 0; i < 44; i++) {
        const life = 0.19 + ((i * 7) % 17) * 0.014;
        if (age > life) continue;
        const angle = i * 2.39996,
          speed = 1.1 + ((i * 17) % 29) * 0.083;
        const vx = Math.cos(angle) * speed,
          vz = Math.sin(angle) * speed;
        const vy = 0.9 + ((i * 13) % 23) * 0.102;
        sparkPose.position.set(
          0.028 + vx * age,
          1.084 + vy * age - 4.905 * age * age,
          vz * age,
        );
        sparkPose.quaternion.setFromUnitVectors(
          vertical,
          velocity.set(vx, vy - 9.81 * age, vz).normalize(),
        );
        const radius = 0.013 * (1 - (0.82 * age) / life);
        sparkPose.scale.set(radius, radius * 5, radius);
        sparkPose.updateMatrix();
        sparks.setColorAt(sparks.count, sparkColor[i % 3]);
        sparks.setMatrixAt(
          sparks.count++,
          sparkPose.matrix.premultiply(anvil.matrixWorld),
        );
      }
    }
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }
  const shapes = {
    sphere: new T.SphereGeometry(0.5, 16, 12),
    cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    cone: new T.ConeGeometry(0.5, 1, 12),
    torus: new T.TorusGeometry(0.445, 0.055, 12, 48),
    rock: new T.DodecahedronGeometry(0.5),
    box: new T.BoxGeometry(),
  };
  for (const shape of Object.values(shapes)) shape.computeBoundingBox();
  const objects = new Map<string, T.Group>();
  const batches = new Map<
    T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>,
    T.Group[]
  >();
  function clearObjects() {
    rig.clear();
    objects.clear();
    for (const mesh of batches.keys()) {
      scene.remove(mesh);
      mesh.material.dispose();
      mesh.dispose();
    }
    batches.clear();
  }

  function build() {
    gizmo.detach();
    clearObjects();
    const groups = new Map<string, SceneNode[]>();
    for (const node of props.nodes) {
      const obj = new T.Group();
      obj.name = node.id;
      objects.set(node.id, obj);
      (objects.get(node.parent || "") || rig).add(obj);
      if (node.shape === "group") continue;
      const key = [
        node.shape,
        node.metal,
        node.rough,
        node.emission,
        node.emission ? node.color : "",
      ].join("/");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(node);
    }
    for (const nodes of groups.values()) {
      const first = nodes[0];
      if (first.shape === "group") continue;
      const material = new T.MeshStandardMaterial({
        roughness: Math.max(0.24, first.rough ?? 0.76),
        metalness: (first.metal ?? 0) * 0.62,
        emissive: first.emission ? first.color : 0x000000,
        emissiveIntensity: first.emission ?? 0,
        flatShading: first.shape === "rock" || first.shape === "cone",
      });
      const mesh = new T.InstancedMesh(
        shapes[first.shape],
        material,
        nodes.length,
      );
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      nodes.forEach((node, i) => mesh.setColorAt(i, new T.Color(node.color)));
      mesh.castShadow = !first.emission;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      batches.set(
        mesh,
        nodes.map((n) => objects.get(n.id)!),
      );
      scene.add(mesh);
    }
  }

  function light() {
    renderer.shadowMap.needsUpdate = true;
    const l = lighting[props.shot.lighting];
    const skyColor = new T.Color(sky[props.shot.lighting]);
    dome.material.uniforms.zenith.value.copy(skyColor).multiplyScalar(0.52);
    const horizon = skyColor.clone().lerp(new T.Color(l.key), 0.18);
    dome.material.uniforms.horizon.value.copy(horizon);
    scene.fog = new T.FogExp2(horizon, l.fog);
    fill.color.set(l.fill);
    key.position.fromArray(l.sun).multiplyScalar(1.7);
    key.color.set(l.key);
    key.intensity = l.strength;
    rim.color.set(l.rim);
    rim.intensity = props.shot.lighting === "daylight" ? 1.5 : 3.3;
    particles.material.color.set(
      props.shot.lighting === "ember" ? 0xff9338 : l.key,
    );
    const forge = props.shot.set === "forge";
    practical.position.set(0, forge ? 1.6 : 2.6, forge ? -2.9 : 1.75);
    practical.intensity = forge ? 48 : props.shot.lighting === "ember" ? 7 : 0;
  }
  const localBox = new T.Box3();
  function sync() {
    rig.updateMatrixWorld(true);
    impactSparks();
    contact.count = 0;
    for (let i = 0; i < props.shot.actors; i++)
      ground("actor-" + i, 0.94, 0.76);
    ground("support", 1.24, 1.24);
    if (props.shot.prop === "table") ground("prop", 3, 1.6);
    if (props.shot.prop === "anvil") ground("prop", 1.32, 1.32);
    contact.instanceMatrix.needsUpdate = true;
    box.box.makeEmpty();
    const selected = objects.get(props.selected);
    for (const [mesh, transforms] of batches) {
      transforms.forEach((obj, i) => {
        mesh.setMatrixAt(i, obj.matrixWorld);
        if (!selected) return;
        for (
          let child: T.Object3D | null = obj;
          child && child !== rig;
          child = child.parent
        ) {
          if (child !== selected) continue;
          box.box.union(
            localBox
              .copy(mesh.geometry.boundingBox!)
              .applyMatrix4(obj.matrixWorld),
          );
          break;
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    box.visible =
      !box.box.isEmpty() && (props.guides || props.tool !== "orbit");
    renderer.shadowMap.needsUpdate = true;
  }
  function pose() {
    for (const node of props.nodes) {
      const obj = objects.get(node.id)!;
      obj.position.fromArray(node.position);
      obj.rotation.set(...node.rotation);
      obj.scale.fromArray(node.scale);
    }
    for (let i = 0; i < props.shot.actors; i++)
      animateActor(objects, i, props.shot, props.progress);
    const prop = objects.get("prop");
    if (prop && props.shot.prop === "ring")
      prop.rotation.y += ease(props.progress) * Math.PI * 1.6;
    const t = props.progress;
    const fleet = objects.get("fleet");
    if (fleet) {
      fleet.position.x += 1.5*t-.75;
      fleet.position.y += .035*Math.sin(4*Math.PI*t);
      fleet.rotation.x += .016*Math.sin(4*Math.PI*t);
    }
    for (const id of ["orrery","facets-0","facets-1","facets-2"]) {
      const jewel = objects.get(id);
      if (jewel) jewel.rotation.y += t * (id === "orrery" ? 1.15 : Math.PI*1.3);
    }
    const stream = objects.get("stream");
    if (stream) stream.scale.x *= 1 + 0.21 * Math.sin(props.progress * 55);
    particles.position.y = props.progress * 0.9;
    sync();
  }
  function draw() {
    dome.position.copy(camera.position);
    renderer.render(scene, camera);
  }
  let frame = 0;
  function invalidate() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
  }
  function reset() {
    const { camera: a, endCamera: b } = props.shot;
    const u = ease(props.progress);
    camera.position.lerpVectors(vec(a.position), vec(b.position), u);
    orbit.target.lerpVectors(vec(a.target), vec(b.target), u);
    camera.fov = T.MathUtils.lerp(a.fov, b.fov, u);
    camera.aspect = props.aspect;
    camera.updateProjectionMatrix();
    orbit.update();
    invalidate();
  }
  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.min(
      1600,
      Math.max(1, Math.round(canvas.clientWidth * scale)),
    );
    renderer.setSize(w, Math.max(1, Math.round(w / props.aspect)), false);
    invalidate();
  }
  function tools() {
    const selected = objects.get(props.selected);
    if (props.tool === "orbit" || !selected) gizmo.detach();
    else {
      gizmo.setMode(props.tool);
      gizmo.attach(selected);
    }
  }
  orbit.addEventListener("change", invalidate);
  gizmo.addEventListener("change", invalidate);
  gizmo.addEventListener("dragging-changed", ({ value }) => {
    orbit.enabled = !value;
  });
  let dragStart: T.Object3D | undefined;
  gizmo.addEventListener("mouseDown", () => {
    dragStart = gizmo.object?.clone(false);
  });
  gizmo.addEventListener("objectChange", sync);
  gizmo.addEventListener("mouseUp", ({ mode }) => {
    const obj = gizmo.object,
      start = dragStart;
    const node = props.nodes.find((n) => n.id === obj?.name);
    if (!obj || !start || !node) return;
    // Commit the local delta against the unanimated transform. This avoids
    // baking a walk or arm pose into the model when editing mid-shot.
    const delta: Adjustment = { id: node.id };
    if (mode === "translate") {
      const p = vec(node.position).add(obj.position).sub(start.position);
      delta.position = tuple(p.x, p.y, p.z);
    } else if (mode === "rotate") {
      const e = new T.Euler(...node.rotation);
      const q = start.quaternion.clone().invert().multiply(obj.quaternion);
      e.setFromQuaternion(new T.Quaternion().setFromEuler(e).multiply(q));
      delta.rotation = tuple(e.x, e.y, e.z);
    } else {
      const s = obj.scale.clone().clampScalar(0.01, 100);
      delta.scale = tuple(s.x, s.y, s.z);
    }
    dragStart = undefined;
    props.onEdit(delta);
  });

  let start: T.Vector2 | undefined;
  const down = (e: PointerEvent) => {
    start =
      e.button === 0 && e.isPrimary && !gizmo.dragging
        ? new T.Vector2(e.clientX, e.clientY)
        : undefined;
  };
  const up = (e: PointerEvent) => {
    if (!start || Math.hypot(start.x - e.clientX, start.y - e.clientY) > 4)
      return;
    start = undefined;
    const rect = canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) * 2) / rect.width - 1,
        1 - ((e.clientY - rect.top) * 2) / rect.height,
      ),
      camera,
    );
    const hit = ray.intersectObjects<
      T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>
    >([...batches.keys()], false)[0];
    const pick =
      hit && hit.instanceId != null
        ? batches.get(hit.object)?.[hit.instanceId]
        : undefined;
    let group: T.Object3D | undefined = pick;
    while (group?.parent && group.parent !== rig) group = group.parent;
    props.onSelect(group?.name || "");
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  build();
  light();
  pose();
  tools();
  resize();
  reset();

  return {
    camera(): Camera {
      return {
        position: tuple(...camera.position.toArray()),
        target: tuple(...orbit.target.toArray()),
        fov: round(camera.fov),
      };
    },
    capture() {
      const hadGizmo = helper.visible,
        hadBox = box.visible;
      helper.visible = box.visible = false;
      const w = Math.round(640 * Math.min(1, props.aspect)) * 2;
      const h = Math.round(640 / Math.max(1, props.aspect)) * 2;
      try {
        renderer.setSize(w, h, false);
        draw();
        return canvas.toDataURL("image/jpeg", 0.95);
      } finally {
        helper.visible = hadGizmo;
        box.visible = hadBox;
        resize();
      }
    },
    reset,
    update(next: Props) {
      const prev = props;
      props = next;
      const rebuild = prev.nodes !== next.nodes;
      const changed = prev.shot.id !== next.shot.id;
      const tick = prev.progress !== next.progress;
      const aspect = prev.aspect !== next.aspect;
      const selection =
        prev.selected !== next.selected ||
        prev.tool !== next.tool ||
        prev.guides !== next.guides;
      if (rebuild) build();
      if (
        prev.shot.lighting !== next.shot.lighting ||
        prev.shot.set !== next.shot.set
      )
        light();
      if (
        rebuild ||
        tick ||
        changed ||
        prev.shot.action !== next.shot.action ||
        prev.shot.duration !== next.shot.duration
      )
        pose();
      else if (selection) sync();
      if (selection || rebuild) tools();
      if (aspect) resize();
      if (
        changed ||
        tick ||
        aspect ||
        JSON.stringify([prev.shot.camera, prev.shot.endCamera]) !==
          JSON.stringify([next.shot.camera, next.shot.endCamera])
      )
        reset();
      if (prev.shot !== next.shot || tick || rebuild || selection) invalidate();
    },
    dispose() {
      ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointerup", up);
      orbit.dispose();
      gizmo.dispose();
      clearObjects();
      Object.values(shapes).forEach((shape) => shape.dispose());
      dome.geometry.dispose();
      dome.material.dispose();
      particles.geometry.dispose();
      particles.material.dispose();
      sparks.geometry.dispose();
      sparks.material.dispose();
      sparks.dispose();
      contact.geometry.dispose();
      contact.material.dispose();
      contact.dispose();
      box.dispose();
      key.shadow.dispose();
      renderer.dispose();
      cancelAnimationFrame(frame);
    },
  };
}

const Viewport = forwardRef<ViewHandle, Props>(function Viewport(props, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof createStage> | null>(null);
  const initial = useRef(props);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    try {
      const instance = createStage(canvas.current!, initial.current);
      stage.current = instance;
      return () => {
        instance.dispose();
        stage.current = null;
      };
    } catch (error) {
      console.error("Could not start 3D viewport", error);
      setUnavailable(true);
    }
  }, []);
  useEffect(() => {
    stage.current?.update(props);
  });
  useImperativeHandle(
    ref,
    () => ({
      capture() {
        if (!stage.current) throw Error("3D viewport unavailable");
        return stage.current.capture();
      },
      camera() {
        return stage.current?.camera() || props.shot.camera;
      },
      reset() {
        stage.current?.reset();
      },
    }),
    [props.shot.camera],
  );

  if (unavailable)
    return (
      <div role="alert" style={{ padding: 24 }}>
        3D view unavailable. Enable WebGL 2 and reload Studio.
      </div>
    );
  return (
    <>
      <canvas
        ref={canvas}
        aria-label="3D set. Drag to orbit, scroll to zoom, click a model to select it."
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          touchAction: "none",
          cursor: props.tool === "orbit" ? "grab" : "default",
        }}
      />
      {props.guides && (
        <svg
          viewBox="0 0 300 300"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
          }}
        >
          <path
            d="M100 0V300 M200 0V300 M0 100H300 M0 200H300"
            stroke="white"
            opacity=".27"
            vectorEffect="non-scaling-stroke"
          />
          <rect
            x="14"
            y="14"
            width="272"
            height="272"
            fill="none"
            stroke="white"
            opacity=".35"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </>
  );
});
export default Viewport;
