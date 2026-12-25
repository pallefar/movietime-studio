import * as THREE from "three/webgpu";
import { clamp, float, log, luminance, max, mix, mrt, normalView, pass, positionView, pow, screenUV, smoothstep, uniform, sRGBTransferEOTF, vec3, vec4, builtinAOContext } from "three/tsl";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { SUN_HEIGHT, landscape } from "../around";
import { cameraAt, markOf, placeAt, verticalFov, type CameraPose } from "../camera";
import { FPS, clipFrames, type ShotStaging, type V3, type World, type WorldItem } from "../types";
import { buildLand, buildLandscape } from "./around";
import { buildItem, buildLitter, placeHeld, placeItem, type Built } from "./build";
import { makeSky, type Sky } from "./sky";

/** The part of an item that needs new geometry when it changes. Moving an item doesn't. */
const shapeOf = (i: WorldItem, mood: string) => JSON.stringify([i.kind, i.size, i.surface, i.color, i.outfit, i.file, i.kind === "house" ? mood : ""]);

/** Depth guides are white 1 m away and black at 70 m, on a logarithmic scale, like the studio's Blender guides. */
const DEPTH_FAR = 70;

const GREY = 0.18;
const CONTRAST = 1.28;
const COLOUR = 1.12;

/** Lets the page breathe between frames. Timers slow down in a hidden tab, and messages don't. */
const ENCODER = `onmessage = async ({ data: { picture, type, port } }) => {
  try {
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    canvas.getContext("2d").drawImage(picture, 0, 0);
    port.postMessage(await canvas.convertToBlob({ type, quality: 0.96 }));
  } catch (err) {
    port.postMessage(String(err));
  }
};`;

const wait = () =>
  new Promise<void>((r) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      r();
    };
    port2.postMessage(0);
  });

export interface LayoutFrames {
  layout: Blob[];
  depth: Blob[];
}

export class StageView {
  readonly renderer: THREE.WebGPURenderer;
  readonly scene = new THREE.Scene();
  readonly lens = new THREE.PerspectiveCamera(40, 1, 0.1, 1200);
  readonly walk = new THREE.PerspectiveCamera(50, 1, 0.1, 1200);
  /** Lines, marks and handles, never part of a picture that is saved. */
  readonly helpers = new THREE.Group();
  onError: (message: string) => void = () => {};

  private built = new Map<string, { shape: string; built: Built }>();
  /** The land, the litter on it and the landscape around, each rebuilt only when it changes. */
  private parts = new Map<string, { key: string; object: THREE.Object3D }>();
  private sky: Sky | null = null;
  private skyKey = "";
  private encoder: Worker | null = null;
  private exposure = uniform(1);
  private sun = new THREE.DirectionalLight();
  private pipelines = new Map<THREE.Camera, THREE.RenderPipeline>();
  private depthMaterial: THREE.MeshBasicNodeMaterial;
  private world: World | null = null;
  private building: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private modelUrl: (file: string) => string
  ) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target, this.helpers);
    const near = clamp(float(1).sub(log(max(positionView.z.negate(), float(1))).div(Math.log(DEPTH_FAR))), 0, 1);
    this.depthMaterial = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false });
    // The canvas stores colours for the screen, so undo that step to save the plain distance.
    this.depthMaterial.colorNode = vec4(sRGBTransferEOTF(vec3(near)) as unknown as THREE.Node<"vec3">, 1);
  }

  async start() {
    await this.renderer.init();
  }

  /** Brings the 3D set in line with the film's set, building only what changed. */
  sync(world: World): Promise<void> {
    this.world = world;
    this.building = this.building.then(() => this.update(world));
    return this.building;
  }

  private async update(world: World) {
    if (this.closed || world !== this.world) return;
    const skyKey = JSON.stringify(world.light);
    if (skyKey !== this.skyKey) {
      this.skyKey = skyKey;
      this.sky?.texture.dispose();
      this.sky = makeSky(world.light);
      this.scene.environment = this.scene.background = this.sky.texture;
      this.scene.fog = world.light.haze > 0.02 ? new THREE.FogExp2(this.sky.haze, Math.pow(world.light.haze, 1.7) * 0.026) : null;
      this.sun.color.copy(this.sky.sun.color);
      this.sun.intensity = this.sky.sun.power;
      this.renderer.toneMappingExposure = this.exposure.value = this.sky.exposure;
    }
    // Pebbles and grass keep clear of the props, so the ground follows them.
    const { mood } = world.light;
    const around = world.around ?? "none";
    const dark = mood === "night" || mood === "dusk";
    this.part("litter", [world.ground, world.items.filter((i) => i.kind !== "figure" && i.kind !== "tree" && i.kind !== "hills").map((i) => [i.at, i.size])], () => buildLitter(world.ground, world.items));
    this.part("land", [world.ground, around, SUN_HEIGHT[mood] < 20 && [mood, world.light.azimuth]], () => buildLand(world.ground, around, world.light));
    const spots = landscape(world);
    this.part("landscape", [spots, dark], () => buildLandscape(spots, mood));
    for (const [id, old] of this.built) {
      const item = world.items.find((i) => i.id === id);
      if (item && shapeOf(item, mood) === old.shape) continue;
      this.remove(old.built.object);
      this.built.delete(id);
    }
    for (const item of world.items) {
      if (this.built.has(item.id)) continue;
      try {
        const built = await buildItem(item, this.modelUrl, mood);
        if (this.closed) return;
        built.object.userData.item = item.id;
        this.built.set(item.id, { shape: shapeOf(item, mood), built });
        this.scene.add(built.object);
      } catch (err) {
        console.error(err);
        this.built.set(item.id, { shape: shapeOf(item, mood), built: { object: new THREE.Group(), pose: () => {} } });
        this.onError(`${item.name} could not be opened.`);
      }
    }
  }

  private part(name: string, from: unknown, make: () => THREE.Object3D) {
    const key = JSON.stringify(from);
    const old = this.parts.get(name);
    if (old?.key === key) return;
    if (old) this.remove(old.object);
    const object = make();
    this.parts.set(name, { key, object });
    this.scene.add(object);
  }

  private remove(object: THREE.Object3D) {
    object.removeFromParent();
    object.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const x of [m.material].flat()) x.dispose();
    });
  }

  /** Sets people, props and the film camera to a moment of the shot. */
  pose(world: World, staging: ShotStaging, t: number, seconds: number, aspect: number): CameraPose {
    for (const item of world.items) {
      const b = this.built.get(item.id);
      if (b) placeItem(world, item, b.built, staging, t, seconds);
    }
    for (const item of world.items) placeHeld(world, item, this.built, staging, t);
    const pose = cameraAt(world, staging, t, seconds);
    this.lens.fov = verticalFov(pose.lens, aspect);
    this.lens.aspect = aspect;
    this.lens.position.set(...pose.position);
    this.lens.up.set(0, 1, 0);
    this.lens.lookAt(...pose.target);
    this.lens.rotateZ((pose.roll * Math.PI) / 180);
    this.lens.updateProjectionMatrix();
    this.aimSun(pose.position, pose.target);
    return pose;
  }

  /** The sun's shadows are sharp only in a limited area, so that area follows the shot. */
  private aimSun(from: V3, to: V3) {
    if (!this.sky) return;
    const far = Math.min(60, Math.max(14, Math.hypot(to[0] - from[0], to[2] - from[2]) * 1.6 + 8));
    const c = new THREE.Vector3((from[0] + to[0]) / 2, to[1], (from[2] + to[2]) / 2);
    const [x, y, z] = this.sky.sun.direction;
    this.sun.target.position.copy(c);
    this.sun.position.set(c.x + x * 120, c.y + y * 120, c.z + z * 120);
    const s = this.sun.shadow.camera;
    if (s.right !== far) {
      s.left = s.bottom = -far;
      s.right = s.top = far;
      s.near = 1;
      s.far = 260;
      s.updateProjectionMatrix();
    }
  }

  private pipeline(camera: THREE.PerspectiveCamera): THREE.RenderPipeline {
    const saved = this.pipelines.get(camera);
    if (saved) return saved;
    const before = pass(this.scene, camera);
    before.setMRT(mrt({ output: normalView }));
    const shade = ao(before.getTextureNode("depth"), before.getTextureNode(), camera);
    shade.radius.value = 0.6;
    const picture = pass(this.scene, camera);
    // Corner shadows are a thing of the near ground. Far away they only turn into stripes.
    const far = smoothstep(25, 70, positionView.z.negate());
    picture.contextNode = builtinAOContext(mix(shade.getTextureNode().sample(screenUV).r, float(1), far));
    const raw = picture.getTextureNode("output").rgb;
    // A film print has deeper shadows and fuller colours than plain light.
    const deep = pow(max(raw, vec3(0)).mul(this.exposure).div(GREY), vec3(CONTRAST)).mul(GREY).div(this.exposure);
    const color = vec4(max(mix(vec3(luminance(deep)), deep, COLOUR), vec3(0)), 1);
    const pipeline = new THREE.RenderPipeline(this.renderer);
    pipeline.outputNode = color.add(bloom(color, 0.12, 0.5, 1.2));
    this.pipelines.set(camera, pipeline);
    return pipeline;
  }

  size(width: number, height: number, ratio = 1) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
  }

  /** three.js draws its passes and shadows once per screen refresh. Filming runs faster than the screen, so each picture asks for its own. */
  private fresh() {
    (this.renderer as unknown as { _nodes: { nodeFrame: { update(): void } } })._nodes.nodeFrame.update();
  }

  render(through: "lens" | "walk") {
    this.fresh();
    this.helpers.visible = through === "walk";
    this.pipeline(through === "lens" ? this.lens : this.walk).render();
  }

  renderDepth() {
    const { background, environment, fog } = this.scene;
    this.helpers.visible = false;
    this.scene.background = new THREE.Color(0);
    this.scene.fog = null;
    this.scene.overrideMaterial = this.depthMaterial;
    const tone = this.renderer.toneMapping;
    // Distance has no shadows, so keep the ones just drawn.
    this.sun.shadow.autoUpdate = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.render(this.scene, this.lens);
    this.renderer.toneMapping = tone;
    this.sun.shadow.autoUpdate = true;
    Object.assign(this.scene, { background, environment, fog, overrideMaterial: null });
  }

  /** Waits for the graphics chip, not for the screen, because the browser slows the screen of a page that is not in front. */
  private async drawn() {
    const { device } = this.renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<unknown> } } };
    if (device) await device.queue.onSubmittedWorkDone();
    await wait();
  }

  private grab(width: number, height: number, type: string): Promise<Blob> {
    const flat = new OffscreenCanvas(width, height);
    const pen = flat.getContext("2d")!;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(this.canvas, 0, 0, width, height);
    return this.encode(flat.transferToImageBitmap(), type);
  }

  /** Saves a picture in a worker. On the page itself the browser waits up to a second for a quiet moment, for every frame. */
  private encode(picture: ImageBitmap, type: string): Promise<Blob> {
    if (!this.encoder) {
      const url = URL.createObjectURL(new Blob([ENCODER], { type: "text/javascript" }));
      this.encoder = new Worker(url);
      URL.revokeObjectURL(url);
    }
    const worker = this.encoder;
    const { port1, port2 } = new MessageChannel();
    return new Promise((done, fail) => {
      port1.onmessage = (e: MessageEvent<Blob | string>) => {
        port1.close();
        if (typeof e.data === "string") fail(new Error(e.data));
        else done(e.data);
      };
      worker.postMessage({ picture, type, port: port2 }, [picture, port2]);
    });
  }

  /** A small picture of a camera idea. */
  async thumbnail(world: World, staging: ShotStaging, t: number, seconds: number, width: number, height: number): Promise<Blob> {
    this.pose(world, staging, t, seconds, width / height);
    this.size(width * 2, height * 2);
    this.render("lens");
    return this.grab(width, height, "image/jpeg");
  }

  /** Every frame of the shot, as a picture and as a depth guide. */
  async film(world: World, staging: ShotStaging, seconds: number, width: number, height: number, progress: (share: number) => boolean): Promise<LayoutFrames | null> {
    const frames = clipFrames(seconds);
    const out: LayoutFrames = { layout: [], depth: [] };
    this.size(width * 2, height * 2);
    for (let f = 0; f < frames; f++) {
      const t = Math.min(1, f / FPS / seconds);
      this.pose(world, staging, t, seconds, width / height);
      this.render("lens");
      out.layout.push(await this.grab(width, height, "image/jpeg"));
      this.renderDepth();
      out.depth.push(await this.grab(width, height, "image/png"));
      if (!progress((f + 1) / frames)) return null;
      await wait();
    }
    return out;
  }

  /** The first frame with real light paths: soft shadows, light bouncing off walls and a lens that blurs. */
  async still(world: World, staging: ShotStaging, seconds: number, width: number, height: number, samples: number, progress: (share: number, stage: string) => boolean): Promise<Blob | null> {
    const [{ WebGPUPathTracer }, { PhysicalCamera }] = await Promise.all([import("three-gpu-pathtracer/webgpu"), import("three-gpu-pathtracer")]);
    const pose = this.pose(world, staging, 0, seconds, width / height);
    const camera = new PhysicalCamera(this.lens.fov, width / height, 0.05, 1200);
    camera.position.copy(this.lens.position);
    camera.quaternion.copy(this.lens.quaternion);
    // Set the film size, so the blur fits the lens in millimetres.
    camera.filmGauge = 36;
    camera.updateProjectionMatrix();
    const subject = world.items.find((i) => i.id === staging.camera.subject);
    const sharp: V3 = subject ? placeAt(markOf(subject, staging), 0).at : pose.target;
    camera.focusDistance = Math.max(0.2, new THREE.Vector3(...sharp).setY(subject ? sharp[1] + subject.size[1] * 0.8 : sharp[1]).distanceTo(camera.position));
    camera.fStop = staging.camera.fstop;
    camera.updateMatrixWorld();
    this.helpers.visible = false;
    this.helpers.removeFromParent();
    this.size(width, height);
    const tracer = new WebGPUPathTracer(this.renderer);
    try {
      tracer.maxBounces = 6;
      tracer.maxSamples = samples;
      tracer.dynamicLowRes = false;
      tracer.renderDelay = 0;
      tracer.fadeDuration = 0;
      this.scene.updateMatrixWorld(true);
      await tracer.setScene(this.scene, camera);
      const end = Date.now() + 180_000;
      for (let i = 0; ; i++) {
        tracer.renderSample();
        await this.drawn();
        if (i % 12 !== 0) continue;
        const { avg } = await tracer.getSampleCountsAsync();
        if (!progress(Math.min(1, avg / samples), tracer.compiling ? "Preparing the light" : "Tracing light")) return null;
        if (tracer.complete || avg >= samples - 0.5 || (Date.now() > end && avg > 24)) break;
        if (Date.now() > end) throw new Error("The light took too long to trace");
      }
      tracer.renderSample();
      return await this.grab(width, height, "image/png");
    } finally {
      tracer.dispose();
      this.scene.add(this.helpers);
    }
  }

  /** The item under a point of the view, given from -1 to 1. */
  pick(x: number, y: number, camera: THREE.Camera): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x, y), camera);
    const objects = [...this.built.values()].map((b) => b.built.object);
    for (const hit of ray.intersectObjects(objects, true)) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.item) return o.userData.item as string;
    }
    return null;
  }

  objectOf(id: string): THREE.Object3D | null {
    return this.built.get(id)?.built.object ?? null;
  }

  dispose() {
    this.closed = true;
    this.encoder?.terminate();
    for (const p of this.pipelines.values()) p.dispose();
    for (const b of this.built.values()) this.remove(b.built.object);
    for (const p of this.parts.values()) this.remove(p.object);
    this.sky?.texture.dispose();
    this.renderer.dispose();
  }
}
