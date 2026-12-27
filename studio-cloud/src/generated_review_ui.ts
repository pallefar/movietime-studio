// The dashboard ships its CSS and client script inline. Keep the optional cut
// separate from the prompt-review UI and from any video generation controls.
export const trailerReviewCss = `
  #tab-storyboard:has(#sbTrailerCut) :is(#sbSummary,#sbEpisodeProvider,#sbMotionStatus,#sbQaFilter,.card>h2>span) { display:none; }
  #tab-storyboard:has(#sbTrailerCut) .card>h2>.row { width:100%; justify-content:space-between; }
  #sbTrailerCut { display:grid; grid-template-columns:minmax(0,1.9fr) minmax(295px,1fr); align-items:center;
    border-radius:14px; border:1px solid var(--border-hi); background:var(--panel-soft); overflow:hidden; }
  #sbTrailerMaster { display:block; width:100%; aspect-ratio:16/9; background:#050608; }
  #sbTrailerCut aside { padding:clamp(16px,2vw,28px); display:grid; gap:14px; }
  #sbTrailerCut .row { justify-content:space-between; }
  #sbTrailerCut h3 { margin:0; font:normal clamp(22px,2vw,29px)/1.12 Georgia,serif; }
  #sbTrailerCut .cut-cue { font-size:13px; font-weight:600; }
  #sbTrailerCut .cut-chapters { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:5px; }
  .cut-chapters button, .cut-mode button { background:var(--panel); color:var(--ink-soft); border:1px solid var(--border);
    font:600 12px/1.3 system-ui,sans-serif; cursor:pointer; padding:8px 0; border-radius:7px; }
  .cut-chapters button { font:600 12px ui-monospace,monospace; }
  .cut-chapters button:hover, .cut-mode button:hover { color:var(--ink); border-color:var(--border-hi); }
  .cut-chapters button[aria-current=true], .cut-mode button[aria-pressed=true] {
    background:var(--gold-soft); color:var(--gold); border-color:var(--border-hi); font-weight:700; }
  .cut-scope { line-height:1.55; margin:14px 0 18px; }
  .cut-scope strong { color:var(--ink); }
  .cut-mode { display:grid; grid-template-columns:1fr 1fr; gap:5px; }
  .cut-editor summary span { color:var(--ink-soft); font-size:11px; font-weight:500; margin-left:6px; }
  .cut-fields { display:grid; gap:10px; padding-top:10px; }
  .cut-fields label { flex:1; min-width:0; font-size:12px; color:var(--ink-soft); }
  .cut-fields input, .cut-fields textarea { display:block; margin-top:5px; padding:7px 8px; }
  .cut-fields input[type=range] { margin:7px 0 0; padding:0; accent-color:var(--gold); }
  .cut-fields output { float:right; color:var(--ink); font-variant-numeric:tabular-nums; }
  .cut-fields .btn:disabled { opacity:.5; cursor:default; }
  .cut-error { color:var(--err); font-size:12px; }
  @media (max-width:930px) {
    #sbTrailerCut { grid-template-columns:minmax(0,1fr); }
    #sbTrailerCut aside { gap:10px; }
    body:has(#tab-storyboard.active #sbTrailerCut) header { position:static; }
  }
  @media (max-width:600px) {
    body:has(#tab-storyboard.active #sbTrailerCut) .main, #tab-storyboard:has(#sbTrailerCut) .card { padding:12px; }
    #sbTrailerCut aside { padding:12px; }
    #sbTrailerCut .cut-chapters { gap:4px; }
  }
`;

export const trailerReviewScript = String.raw`
const trailerEndpoint = '/api/director/trailer-cut';
let trailerReview = null;
// Keep unsaved work in this page across storyboard refreshes, never in storage.
// Each key includes the motion revision, the cut revision and the matched shot.
const trailerDrafts = new Map();
function resetTrailerReview() {
  trailerReview?.dispose();
  trailerReview = null;
  if (getActiveBrandId() !== 'chronicles_of_arda' || document.getElementById('sbEpisode').value !== '91') {
    trailerDrafts.clear();
  }
}
function validTrailerEdit(edit, frames) {
  return edit && Number.isInteger(edit.startFrame) && Number.isInteger(edit.endFrame) &&
    edit.startFrame >= 0 && edit.startFrame < edit.endFrame && edit.endFrame <= frames &&
    Number.isInteger(edit.brightness) && edit.brightness >= 50 && edit.brightness <= 150 &&
    typeof edit.note === 'string' && edit.note.length <= 1200;
}
const cutNumber = n => String(n).padStart(2, '0');
async function loadTrailerReview(reviews, manifest, base, current, options) {
  const rows = [...reviews].sort((a,b) => a.shot_number - b.shot_number);
  if (!base || rows.length !== 28 || manifest?.shots?.length !== 28 ||
      new Set(rows.map(s => s.id)).size !== 28 ||
      !rows.every((s,i) => s.shot_number === i+1 && s.episode_number === 91 && motionBase(s) === base &&
        typeof s.id === 'string' && s.id && s.draft && s.draft.approved === false)) return;

  // A partial, mixed or stale cut must never replace a single C++ reference.
  try {
    const response = await fetch(trailerEndpoint, options);
    if (!current() || !response.ok) return;
    const cut = await response.json();
    if (!current() || cut?.ok !== true || cut.projectId !== reviewProject || cut.episodeId !== reviewEpisode ||
        cut.episodeNumber !== 91 || typeof cut.revision !== 'string' || !/^[a-f0-9]{16}$/.test(cut.revision) ||
        typeof cut.version !== 'string' || !cut.version || !Array.isArray(cut.shots) || cut.shots.length !== 28 ||
        !cut.edits || typeof cut.edits !== 'object' || Array.isArray(cut.edits)) return;
    const root = base + 'edits/' + cut.revision + '/';
    if (cut.masterR2Key !== root + 'master.mp4') return;
    const shots = [...cut.shots].sort((a,b) => a.shotNumber - b.shotNumber);
    if (!shots.every((shot,i) => shot.shotNumber === i+1 && shot.id === rows[i].id &&
          shot.videoR2Key === root + cutNumber(i+1) + '.mp4' && Number.isSafeInteger(shot.frames) &&
          shot.frames === rows[i].draft.durationSec * 24)) return;
    for (const [key, edit] of Object.entries(cut.edits)) {
      const shot = shots[Number(key)-1];
      if (!shot || key !== String(shot.shotNumber) || !validTrailerEdit(edit, shot.frames)) return;
    }
    trailerReview = makeTrailerReview(rows, shots, cut, current, options);
  } catch { /* Older deployments and unavailable media keep the read-only storyboard. */ }
}

function makeTrailerReview(rows, shots, cut, current, options) {
  const media = '/api/r2/object/';
  const grid = document.getElementById('storyboardGrid');
  const panel = document.createElement('section');
  panel.id = 'sbTrailerCut';
  panel.setAttribute('aria-label', 'Full trailer and shot navigation');
  panel.innerHTML =
    '<video id="sbTrailerMaster" controls playsinline preload="metadata" aria-label="Full trailer with sound"></video>' +
    '<aside><div class="row"><span class="tag gold">Episode 91</span><span class="meta cut-duration"></span></div>' +
    '<h3>The Silmarillion Illustrated</h3>' +
    '<div class="cut-chapters" role="group" aria-label="Seek to shot in trailer"></div>' +
    '<div class="cut-cue"></div><div class="row"><button class="btn accent sm" type="button">Review shot</button></div></aside>';
  const scope = document.createElement('div');
  scope.className = 'meta cut-scope';
  scope.innerHTML = '<strong>28 edited takes</strong> · Compare each take with its C++ motion reference. Saved trims, exposure and notes apply to shot previews only. The full trailer and originals stay unchanged.';
  const master = panel.querySelector('video');
  const chapters = panel.querySelector('.cut-chapters');
  const cue = panel.querySelector('.cut-cue');
  const open = panel.querySelector('.btn');
  const pdf = document.getElementById('sbReviewPdf');
  if (pdf && !pdf.hidden && pdf.hasAttribute('href')) {
    const link = pdf.cloneNode(true);
    link.removeAttribute('id');
    link.textContent = 'C++ review PDF';
    open.after(link);
  }
  const clock = frames => cutNumber(Math.floor(frames/1440)) + ':' + cutNumber(Math.floor(frames/24)%60) +
    (frames%24 ? '.' + String(Math.round(frames%24/24*100)).padStart(2,'0') : '');
  const starts = [];
  let total = 0, selected = -1;
  for (const shot of shots) {
    starts.push(total);
    total += shot.frames;
  }
  panel.querySelector('.cut-duration').textContent = 'Full mix · ' + clock(total) + ' · 24 fps';
  function center(element) {
    const header = document.querySelector('header');
    const inset = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
    window.scrollBy(0, element.getBoundingClientRect().top - inset - 16);
  }
  function select(index) {
    if (index === selected) return;
    chapters.children[selected]?.removeAttribute('aria-current');
    selected = index;
    chapters.children[index].setAttribute('aria-current', 'true');
    cue.textContent = clock(starts[index]) + ' · ' + rows[index].draft.title;
    open.textContent = 'Review shot ' + cutNumber(index+1);
  }
  function seek(index) {
    master.currentTime = starts[index] / 24;
    select(index);
  }
  rows.forEach((s,i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = cutNumber(i+1);
    button.title = 'Shot ' + button.textContent + ' · ' + clock(starts[i]) + ' · ' + s.draft.title;
    button.setAttribute('aria-label', button.title);
    button.onclick = () => seek(i);
    chapters.appendChild(button);
  });
  select(0);
  master.ontimeupdate = master.onseeking = () => {
    const frame = Math.floor(master.currentTime * 24);
    select(starts.findLastIndex(start => start <= frame));
  };
  master.poster = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
  master.src = media + cut.masterR2Key;
  open.onclick = () => {
    master.pause();
    const card = grid.children[selected];
    center(card);
    card.querySelector('video').focus({preventScroll:true});
  };

  let playing = null, saving = null, conflict = false;
  const refreshEditors = [];
  function track(video) {
    video.addEventListener('play', () => {
      if (!current()) { video.pause(); return; }
      if (playing !== video) playing?.pause();
      playing = video;
    });
  }
  track(master);
  const worldHost = document.createElement('div');
  const world = forgeDesk(worldHost);
  track(world.video);
  const lazy = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.preload = 'metadata';
      lazy.unobserve(entry.target);
    }
  }, {rootMargin:'160px'});
  function addTake(card, s, body, line, add) {
    const i = s.shot_number - 1;
    const {frames, videoR2Key, shotNumber} = shots[i];
    const draftKey = videoR2Key + '|' + s.id;
    const jump = add(line, 'button', 'btn ghost sm', 'In trailer · ' + clock(starts[i]));
    jump.type = 'button';
    jump.onclick = () => {
      seek(i);
      center(master);
      master.focus({preventScroll:true});
      master.play().catch(() => {});
    };
    const video = document.createElement('video');
    video.controls = video.playsInline = true;
    video.preload = lazy ? 'none' : 'metadata';
    card.prepend(video);
    track(video);
    lazy?.observe(video);
    const modes = add(body, 'div', 'cut-mode');
    const take = add(modes, 'button', '', 'Edited take');
    const motion = add(modes, 'button', '', 'C++ motion');
    take.type = motion.type = 'button';
    const editor = add(body, 'details', 'cut-editor');
    editor.innerHTML =
      '<summary>Trim, exposure &amp; notes <span></span></summary>' +
      '<div class="cut-fields"><div class="row"><label>In frame<input type="number" min="0" step="1" required></label>' +
      '<label>Out frame<input type="number" min="1" step="1" required></label></div>' +
      '<div class="meta cut-length"></div>' +
      '<label>Exposure <output></output><input type="range" min="50" max="150" step="1"></label>' +
      '<label>Edit note<textarea maxlength="1200" rows="2"></textarea></label>' +
      '<div class="row"><button type="button" class="btn sm">Preview</button>' +
      '<button type="button" class="btn ghost sm">Revert</button>' +
      '<button type="button" class="btn accent sm">Save edits</button></div>' +
      '<div role="status" class="meta"></div></div>';
    const [start,end,light,note] = editor.querySelectorAll('input,textarea');
    const [preview,revert,save] = editor.querySelectorAll('button');
    const badge = editor.querySelector('summary span');
    const status = editor.querySelector('[role=status]');
    const length = editor.querySelector('.cut-length');
    start.max = frames-1;
    end.max = frames;
    const initial = {startFrame:0,endFrame:frames,brightness:100,note:''};
    let saved = cut.edits[shotNumber] || initial;
    let edit, edited = true, failure = '';
    function fill(value) {
      start.value = value.startFrame;
      end.value = value.endFrame;
      light.value = value.brightness;
      note.value = value.note;
      update();
    }
    function refresh() {
      const dirty = trailerDrafts.has(draftKey);
      const valid = validTrailerEdit(edit, frames);
      const pending = saving === shotNumber;
      const error = !valid ? 'Enter whole frames from 0 to ' + frames + ', with In before Out.'
        : conflict ? 'A newer edit exists. Refresh Storyboard to compare. Your draft will stay here.' : failure;
      badge.textContent = pending ? 'Saving…' : dirty ? 'Unsaved' : saved !== initial ? 'Saved' : '';
      status.className = error ? 'cut-error' : 'meta';
      status.textContent = error || (dirty ? 'Revert restores the latest saved settings.' : badge.textContent);
      preview.disabled = !valid;
      revert.disabled = pending || !dirty;
      save.disabled = !dirty || !valid || conflict || saving !== null;
    }
    refreshEditors.push(refresh);
    function update(event) {
      failure = '';
      edit = {startFrame:start.valueAsNumber, endFrame:end.valueAsNumber, brightness:light.valueAsNumber, note:note.value};
      if (Object.keys(edit).some(k => edit[k] !== saved[k])) trailerDrafts.set(draftKey, edit);
      else trailerDrafts.delete(draftKey);
      editor.querySelector('output').textContent = edit.brightness + '%';
      const valid = validTrailerEdit(edit, frames);
      length.textContent = (valid ? (edit.endFrame-edit.startFrame) + ' of ' : '') + frames + ' frames · 24 fps · Out excluded';
      if (edited) {
        video.style.filter = 'brightness(' + edit.brightness + '%)';
        if (!event || event.target === start || event.target === end) {
          video.pause();
          if (valid && video.readyState) video.currentTime = (event?.target === end ? edit.endFrame-1 : edit.startFrame)/24;
        }
      }
      refresh();
    }
    editor.oninput = update;
    fill(trailerDrafts.get(draftKey) || saved);
    editor.open = trailerDrafts.has(draftKey);
    revert.onclick = () => fill(saved);

    // Keep native controls and scrubbing, with a frame-rate check during playback.
    function constrain() {
      if (!edited || !validTrailerEdit(edit, frames)) return;
      if (video.currentTime + 0.00001 < edit.startFrame/24 || video.currentTime >= edit.endFrame/24) {
        video.currentTime = edit.startFrame/24;
      }
    }
    let timer;
    function tick() {
      if (!edited || video.paused || !video.isConnected) return;
      constrain();
      timer = requestAnimationFrame(tick);
    }
    video.onplaying = () => { cancelAnimationFrame(timer); tick(); };
    video.onpause = () => cancelAnimationFrame(timer);
    video.ontimeupdate = video.onseeking = video.onloadedmetadata = constrain;
    function choose(useTake) {
      video.pause();
      edited = useTake;
      editor.hidden = !edited;
      take.setAttribute('aria-pressed', String(edited));
      motion.setAttribute('aria-pressed', String(!edited));
      video.setAttribute('aria-label', (edited ? 'Edited take' : 'C++ motion') + ' for shot ' + shotNumber);
      video.style.filter = edited ? 'brightness(' + edit.brightness + '%)' : '';
      if (edited) video.removeAttribute('poster');
      else video.poster = media + s.keyframe_r2_key;
      video.loop = edited;
      video.src = media + (edited ? videoR2Key : s.video_r2_key);
    }
    take.onclick = () => { if (!edited) choose(true); };
    motion.onclick = () => { if (edited) choose(false); };
    // The full mix fades in from black. Use the white city's first frame as
    // cover art, without seeking the master or requesting another asset.
    if (shotNumber === 4) {
      video.preload = 'metadata';
      video.requestVideoFrameCallback?.(() => {
        if (!edited || !current() || !master.paused || master.currentTime !== 0) return;
        const poster = document.createElement('canvas');
        poster.width = 1280;
        poster.height = 720;
        poster.getContext('2d').drawImage(video, 0, 0, poster.width, poster.height);
        master.poster = poster.toDataURL('image/jpeg', 0.9);
      });
    }
    choose(true);
    preview.onclick = () => {
      video.currentTime = edit.startFrame/24;
      video.play().catch(() => { failure = 'Could not play this take. Refresh to retry.'; refresh(); });
    };

    // The edit version is shared by the entire trailer. Serialize explicit saves.
    save.onclick = async () => {
      if (save.disabled || !current() || !edited) return;
      const snapshot = edit;
      saving = shotNumber;
      failure = '';
      refreshEditors.forEach(fn => fn());
      try {
        const response = await fetch(trailerEndpoint, {
          ...options, method:'PUT', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({revision:cut.revision, version:cut.version, shotNumber, edit:snapshot})
        });
        if (!current()) return;
        if (response.status === 409) { conflict = true; return; }
        const result = await response.json();
        if (!current()) return;
        if (!response.ok || result?.ok !== true || typeof result.version !== 'string' || !result.version) throw Error();
        cut.version = result.version;
        saved = snapshot;
        update({target:note});
      } catch {
        failure = 'Edits could not be saved. Check your connection and try again.';
      } finally {
        saving = null;
        if (current()) refreshEditors.forEach(fn => fn());
      }
    };
  }
  return {
    addTake,
    render() {
      if (panel.isConnected) return;
      grid.before(panel, scope, worldHost);
      grid.replaceChildren(...rows.map(s => buildShotCardEl(s, false)));
    },
    pause() { playing?.pause(); },
    dispose() {
      playing?.pause();
      lazy?.disconnect();
      panel.remove();
      world.dispose();
      scope.remove();
    }
  };
}
`;
