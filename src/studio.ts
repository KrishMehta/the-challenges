import * as T from 'three';

import type { Duel, Event } from './game/duel';
import { imogen, type Fighter } from './game/fighters';
import { clamp, delta, ease, front, heading, mix, right, v } from './game/frame';
import { riseTime } from './game/grapple';
import { loadFighter, riderAssets, type Model } from './rider';
import { dagger } from './rider/steel';
import type { Preferences } from './save';
import { createHall, type HallMood } from './world/hall';
import { contactShadows } from './world/contact';
import { Detail } from './world/detail';
import { arrivalCamera, clearance, target, type Subject } from './world/framing';
import { impacts } from './world/impact';
import { createLens } from './world/lens';

type Desk = Awaited<ReturnType<typeof import('./world/ledger').desk>>;

type Mountains = Awaited<ReturnType<typeof import('./world/ascent').createAscent>>;
export type Shot =
  | 'home'
  | 'view'
  | 'walk'
  | 'list'
  | 'book'
  | 'demo'
  | 'duel'
  | 'result'
  | 'review'
  | 'watch'
  | 'outside'
  | 'talk'
  | 'portrait'
  | 'quiet';
export type Cast = { fighter: Fighter; extra?: boolean; invisible?: boolean };
export type SceneFrame = {
  shot: Shot;
  cast: Cast[];
  mood: HallMood;
  time: number;
  duel?: Duel;
  week?: number;
  standby?: readonly number[];
  speed?: number;
  seek?: boolean;
  subject?: Subject;
  zoom: number;
  progress: number;
  yaw: number;
};
export function frame(): SceneFrame {
  return { shot: 'home', cast: [], mood: 'day', time: 0, zoom: 0.26, progress: 0, yaw: 0 };
}

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const bladeUp = v(0, 1, 0);

export class Studio {
  readonly renderer: T.WebGLRenderer;
  private optics?: ReturnType<typeof createLens>;
  readonly hallScene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(38, 1, 0.045, 135);
  private hall = createHall(this.hallScene);
  private desk?: Desk;
  private furniture?: Promise<Desk>;
  private outdoors?: Mountains;
  private arriving?: Promise<Mountains>;
  private active: Model[] = [];
  private stock = new Map<string, Promise<Model>>();
  private debris = impacts();
  private shadows = contactShadows();
  private knives = Array.from({ length: 6 }, dagger);
  private serial = 0;
  private readonly small = matchMedia('(pointer:coarse)').matches;
  private detail = new Detail(this.small);
  private get quality() {
    return this.detail.level;
  }
  private pixelWidth = 0;
  private pixelHeight = 0;
  private focus = v();
  private yaw = 0.93;
  private elevated = 0;
  private orbit = 0;
  private manual = 0;
  private first = false;
  private close = 0;
  private range = 4;
  private room = 0;
  private cut = true;
  private previous: Shot = 'home';
  private loaded = false;
  private lobbyReady = false;
  private facesReady = false;
  private target = v();
  private shake = 0;
  private onField = false;
  private keyFrame = -1;
  private motionTime = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private prefs: Preferences
  ) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.optics = createLens(this.renderer);
    this.hallScene.add(this.debris.points, ...this.knives);
    this.resize();
  }

  resize() {
    const h = innerHeight || 1,
      w = innerWidth || 1;
    this.detail.select(this.prefs.quality);
    const [width, height] = this.detail.size(w, h, devicePixelRatio);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.enabled = this.quality > 0;
    this.optics?.resize(width, height, this.quality);
    if (width === this.pixelWidth && height === this.pixelHeight) return;
    this.pixelWidth = width;
    this.pixelHeight = height;
    this.renderer.setSize(width, height, false);
    this.detail.restart();
  }

  private prepareDesk() {
    return (this.furniture ??= import('./world/ledger')
      .then(m => m.desk(this.hall.timber))
      .then(d => {
        this.desk = d;
        this.hallScene.add(d.hall);
        return d;
      })
      .catch(e => {
        this.furniture = undefined;
        throw e;
      }));
  }

  prepareOutside() {
    return (this.arriving ??= import('./world/ascent')
      .then(async m => {
        this.outdoors = await m.createAscent(this.quality);
        return this.outdoors;
      })
      .catch(e => {
        this.arriving = undefined;
        throw e;
      }));
  }

  private cast(state: SceneFrame, preview: boolean, light = this.quality === 0) {
    const wanted: string[] = [];
    const work = state.cast.map(({ fighter, extra }) => {
      const simple = !!extra || preview;
      const base = fighter.id + '-' + (simple ? 'extra' : light ? 'light' : 'hero');
      let key = base;
      while (wanted.includes(key)) key += '+';
      wanted.push(key);
      let pending = this.stock.get(key);
      if (!pending) {
        pending = loadFighter(fighter.id, simple, light).catch(e => {
          this.stock.delete(key);
          throw e;
        });
      }
      this.stock.delete(key);
      this.stock.set(key, pending);
      return pending;
    });
    return { work: Promise.all(work), wanted };
  }

  // The first upload of the large leather and skin maps can stall the
  // opening animation. Use the frames with the low-detail pair on screen.
  private async warmRiders(models: Model[], serial: number) {
    const maps = new Set<T.Texture>();
    for (const model of models) {
      model.group.traverse(part => {
        if (!(part instanceof T.SkinnedMesh)) return;
        const m = part.material as T.MeshStandardMaterial;
        for (const texture of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) {
          if (texture && texture.width >= 512) maps.add(texture);
        }
      });
    }
    for (const texture of maps) {
      if (serial !== this.serial) return;
      this.renderer.initTexture(texture);
      await new Promise(requestAnimationFrame);
    }
    if (serial !== this.serial) return;
    const output = this.renderer.getRenderTarget();
    const compiled = [];
    try {
      if (this.optics && this.quality) this.renderer.setRenderTarget(this.optics.frame);
      for (const m of models) compiled.push(this.renderer.compileAsync(m.group, this.camera, this.hallScene));
    } finally {
      this.renderer.setRenderTarget(output);
    }
    await Promise.all(compiled);
  }

  private async refine(state: SceneFrame, serial: number) {
    // On a slow start the next playable scene needs three small heads
    // before it needs the full leather maps. Load those first, then give
    // the two featured riders their detailed faces while the room fills in.
    if (this.hall.streaming && state.standby) await Promise.allSettled(state.standby.map(id => riderAssets(id, true)));
    void this.hall.refine();
    if (serial !== this.serial) return;
    const replace = async (light: boolean) => {
      const models = await this.cast(state, false, light).work;
      if (serial !== this.serial) return false;
      await this.warmRiders(models, serial);
      if (serial !== this.serial) return false;
      for (const m of this.active) m.group.removeFromParent();
      this.active = models;
      for (const m of models) {
        m.showHead(true);
        this.hallScene.add(m.group);
      }
      return true;
    };
    if (this.hall.streaming && !this.facesReady && this.quality > 0) {
      if (!(await replace(true))) return;
      this.facesReady = true;
      performance.mark('faces-ready');
    }
    if (!(await replace(this.quality === 0))) return;
    this.lobbyReady = true;
    performance.mark('riders-ready');
  }

  async use(state: SceneFrame) {
    const serial = ++this.serial;
    const outside = state.shot === 'outside';
    const opening = state.cast[0]?.fighter.id === 0 && state.cast[1]?.fighter.id === imogen;
    const firstBout = state.shot === 'duel' && opening && this.hall.streaming && !state.duel?.rules.armed;
    const preview = !this.lobbyReady && (state.shot === 'home' || (state.shot === 'walk' && opening) || firstBout);
    const { work, wanted } = this.cast(state, preview && !this.facesReady, preview || this.quality === 0);
    const book = state.shot === 'book',
      list = state.shot === 'list';
    const [models] = await Promise.all([
      work,
      this.hall.ready,
      outside ? this.prepareOutside() : null,
      book || list ? this.prepareDesk() : null
    ]);
    if (serial !== this.serial) return false;
    for (const a of this.active) a.group.removeFromParent();
    for (const k of this.stock.keys()) {
      if (this.stock.size <= (this.small ? 6 : 9)) break;
      if (wanted.includes(k)) continue;
      this.stock.get(k)?.then(
        m => m.dispose(),
        () => {}
      );
      this.stock.delete(k);
    }
    if (book || list) this.desk!.open(book ? state.week! : 0);
    else if (this.desk) this.desk.hall.visible = false;
    // Results and review share one live bout. Keep its contact particles
    // until leaving that bout, including when opening the same review twice.
    if (state.shot !== 'review' && state.shot !== 'result') this.debris.clear();
    this.onField = outside;
    this.active = models;
    const scene = outside ? this.outdoors!.scene : this.hallScene;
    scene.add(this.shadows.mesh);
    for (const m of models) {
      scene.add(m.group);
      m.showHead(true);
      if (m.background) {
        m.group.traverse(part => {
          if (part instanceof T.SkinnedMesh)
            part.castShadow = part.name === 'Uniform' || (preview && ['Hair', 'Face'].includes(part.name));
        });
      }
    }
    this.loaded = true;
    this.first = false;
    this.center();
    this.shake = 0;
    this.cut = true;
    this.detail.restart();
    this.render(state, 0);
    if (preview) {
      // Let the menu paint and accept input before fetching the close-up meshes.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          void this.refine(state, serial).catch(() => {
            /* The playable preview stays up. The next scene can retry the files. */
          });
        })
      );
    }
    return true;
  }

  pivot(dx: number, dy: number) {
    this.manual = 1.95;
    this.orbit = clamp(this.orbit - dx, -2.15, 2.15);
    this.elevated = clamp(this.elevated + dy, -0.45, 1.02);
  }
  center() {
    this.orbit = this.elevated = this.manual = 0;
  }
  contact(duel: Duel, event: Event) {
    if (this.quality && !this.prefs.motion)
      this.debris.cue(duel, event, this.previous === 'duel' ? duel.time : undefined);
  }
  hit(n: number) {
    if (!this.prefs.motion) this.shake = Math.max(this.shake, 0.018 * n);
  }

  private lens(yaw: number, centre: T.Vector3, distance: number, height: number, fov: number, offset = 0) {
    const camera = this.camera;
    camera.fov = fov;
    camera.position.copy(centre).addScaledVector(front(yaw), -distance);
    camera.position.y = height;
    camera.lookAt(centre);
    if (offset) camera.setViewOffset(innerWidth, innerHeight, -offset * innerWidth, 0, innerWidth, innerHeight);
  }

  private fighting(state: SceneFrame, dt: number) {
    const d = state.duel!,
      h = d.grip,
      me = d.you,
      other = d.rival;
    const camera = this.camera,
      still = this.prefs.motion;
    const alpha = (rate: number) => (this.cut ? 1 : damp(rate, dt));
    const targetAngle = h ? h.yaw + (h.top === me ? 0 : Math.PI) : heading(me.pos, other.pos);
    const close = h
      ? h.phase === 'rise'
        ? h.fromFloor
          ? 1 - ease(0.13, 0.89, h.age / riseTime(h))
          : 0
        : h.phase === 'pin'
          ? 1
          : h.phase === 'tie'
            ? 0
            : (h.phase === 'down' ? 0.427 : 1) * ease(0, 0.57, h.age)
      : 0;
    const wantFirst = this.prefs.view === 'first' && state.shot === 'duel' && !h;
    if (this.first !== wantFirst) {
      this.first = wantFirst;
      this.cut = true;
    }
    if (wantFirst) {
      this.yaw += delta(targetAngle + this.orbit * 0.39 - this.yaw) * alpha(15);
      const origin = me.points.head.clone();
      const near = 1 - ease(0.55, 1.45, d.distance);
      origin.y = mix(me.scale * 1.54, origin.y, still ? 0.1 : 0.34);
      origin.addScaledVector(front(this.yaw), 0.044 - 0.082 * near);
      camera.position.copy(origin);
      this.focus.lerp(other.points.sternum.clone().lerp(other.points.head, 0.233 + 0.39 * near), alpha(18));
      const focus = this.focus.clone().addScaledVector(right(this.yaw), this.orbit * 0.7);
      focus.y += this.elevated * 0.6;
      camera.lookAt(focus);
      camera.near = 0.042;
      camera.fov = clamp(79 / Math.min(camera.aspect / 1.54, 1.05), 69, 88);
      return;
    }
    this.close = mix(this.close, close, alpha(still ? 10 : 15));
    const mid = me.pos.clone().lerp(other.pos, 0.5);
    const z = this.close;
    if (h) mid.lerp(h.under.points.sternum, 0.209 * z);
    mid.y = mix((me.scale + other.scale) * 0.403 + 0.011, 0.242, z);
    const angle = targetAngle + mix(still ? 1.259 : 1.095, h?.under === me ? 0.765 : 2.602, z) + this.orbit;
    const speed = still ? 2.46 : 4.03;
    const error = delta(angle - this.yaw);
    this.yaw += this.cut ? error : clamp(error * alpha(still ? 4.45 : 7.86), -dt * speed, dt * speed);
    this.focus.lerp(mid, alpha(12));
    const fov = still ? 39.5 : 38.3;
    const vertical =
      1.024 +
      0.167 * Math.max(0, d.distance - 1) +
      (state.shot === 'review' && this.cut ? 0 : 0.079 * clamp(Math.abs(error)));
    const horizontal = (d.distance * 0.5 + 0.696) / Math.max(0.37, camera.aspect);
    const dist = Math.max(vertical, horizontal) / Math.tan((fov * Math.PI) / 360);
    const gettingUp = h?.phase === 'rise' && h.fromFloor ? Math.sin(Math.PI * clamp(h.age / riseTime(h))) : 0;
    const aim = mix(dist, Math.max(still ? 2.063 : 1.731, 1.72 / camera.aspect), z) + gettingUp * 0.796;
    this.range = mix(this.range, aim, alpha(7.9));
    const review = state.shot === 'review';
    this.lens(
      this.yaw + (review ? state.yaw : 0),
      this.focus,
      this.range,
      mix(1.404, still ? 2.57 : 2.206, z) + this.elevated,
      fov
    );
    const preview = state.shot === 'demo' || state.shot === 'result';
    const tall = camera.aspect <= 1;
    const raised = !preview && state.shot === 'duel' ? z * (this.small ? 0.053 : 0.035) : 0;
    const width = preview ? (tall ? 1 : 0.478) : this.small && !review ? 0.82 : 1;
    const height = preview && tall ? 0.415 : review ? (innerHeight <= 520 ? 0.754 : 0.824) : 1 - 2 * raised;
    const required = clearance(camera, d, width, height);
    // A boot may enter the frame very quickly. Return more slowly to
    // the usual distance to avoid pumping with each step.
    this.room = this.cut ? required : Math.max(required, mix(this.room, required, alpha(3.1)));
    camera.translateZ(this.room);
    if (preview) {
      if (tall) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.277, innerWidth, innerHeight);
      else camera.setViewOffset(innerWidth, innerHeight, -0.233 * innerWidth, 0, innerWidth, innerHeight);
    } else if (review) {
      if (state.subject) {
        const blend = ease(0, 0.42, state.zoom);
        camera.lookAt(this.focus.clone().lerp(target(d, state.subject), blend));
      }
      camera.zoom = 1 + (state.subject ? 2.42 : 1.69) * state.zoom;
      camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.035, innerWidth, innerHeight);
    } else if (raised > 0.001) {
      camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * raised, innerWidth, innerHeight);
    }
    if (this.shake > 0 && !still) camera.position.x += Math.sin(state.time * 157) * this.shake;
    this.shake = Math.max(0, this.shake - dt * 0.27);
  }

  private shoot(state: SceneFrame, dt: number) {
    const c = this.camera;
    if (c.view?.enabled) c.clearViewOffset();
    c.near = 0.054;
    c.far = 148;
    c.zoom = 1;
    const compact = c.aspect <= 1;
    this.cut ||= this.previous !== state.shot;
    this.previous = state.shot;
    this.first = this.first && state.shot === 'duel';
    this.manual = Math.max(0, this.manual - dt);
    if (!this.manual) {
      this.orbit *= Math.exp(-3.25 * dt);
      this.elevated *= Math.exp(-3.25 * dt);
    }
    const f = state.cast[0].fighter;
    const sway = this.prefs.motion ? 0 : Math.sin(this.motionTime * 0.206);
    const spread = clamp(1.6 / c.aspect, 0.92, 1.6);
    switch (state.shot) {
      case 'home': {
        const distance = 3.86 + 0.046 * sway;
        this.lens(
          -0.573 + 0.053 * sway,
          v(0, compact ? 1.249 : 1.171, 0),
          distance,
          1.067 + 0.041 * sway,
          compact ? clamp(25.5 / c.aspect, 34, 65) : 19.48 * spread,
          compact ? 0 : 0.244 - 0.1 * clamp(c.aspect - 1.7)
        );
        if (compact) c.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.108, innerWidth, innerHeight);
        break;
      }
      case 'talk': {
        const partner = state.cast[1].fighter;
        const h = 1.595 * partner.scale;
        const formal = f.mode === 'spar';
        const finish = partner.id === 8;
        const y = h - (formal ? 0.405 : finish ? 0.162 : 0.223);
        const dy = compact ? 0.19 : 0;
        const height = formal ? 1.23 : 1.51;
        this.lens(
          (formal ? 0.586 : finish ? 0.209 : 0.255) + 0.028 * sway,
          v(0, y - dy, 0),
          formal ? 3.77 : 3.17,
          height + 0.021 * sway,
          compact ? 36 : (formal ? 19.21 : finish ? 15.41 : 17.08) * spread,
          compact ? 0.03 : 0.244 - 0.046 * clamp(c.aspect - 1.79)
        );
        break;
      }
      case 'portrait': {
        const height = 1.58 * f.scale;
        this.lens(
          state.yaw + sway * 0.036,
          v(0, height - 0.136 + 0.026 * clamp((c.aspect - 1.52) * 3.9), 0),
          2.02,
          height - 0.11 + 0.034 * sway,
          compact ? 37 : 24.38 * spread,
          compact ? 0.01 : 0.236
        );
        break;
      }
      case 'view': {
        const z = state.zoom;
        const low = ease(0, 0.49, z);
        this.lens(
          Math.PI + state.yaw,
          v(0, mix(compact ? 1.228 : 0.887, 1.588, low) * f.scale, -0.041),
          mix(compact ? 3.062 : 3.32, 0.69, z) * f.scale,
          mix(1.23, 1.62, low) * f.scale,
          compact ? mix(42, 56, z) : 36,
          compact ? 0 : 0.212
        );
        if (compact) c.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.246, innerWidth, innerHeight);
        break;
      }
      case 'walk':
      case 'quiet': {
        const handoff = state.shot === 'quiet' ? (this.prefs.motion ? 0.53 : state.progress) : undefined;
        arrivalCamera(c, f.pos, handoff, this.orbit, this.elevated);
        break;
      }
      case 'list':
        this.lens(0, v(0, 0.147, clamp(f.pos.z - 1.74, -3.06, 0.53)), 4.675, 5.89, 47.5);
        break;
      case 'demo':
        this.cut ||= state.progress === 0;
        this.fighting(state, dt);
        break;
      case 'review':
        this.cut ||= !!state.seek;
        state.seek = false;
        this.fighting(state, dt);
        break;
      case 'result':
      case 'watch':
      case 'duel':
        this.fighting(state, dt);
        break;
    }
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.cut = false;
  }

  render(state: SceneFrame, dt: number) {
    if (!this.loaded || state.cast.length !== this.active.length) return;
    if (state.shot !== 'book' && !document.hidden && this.detail.observe(dt)) this.resize();
    dt *= state.speed ?? 1;
    this.motionTime += dt;
    this.renderer.toneMappingExposure =
      state.shot === 'demo' ? 0.03 + 0.97 * ease(0, 0.088, Math.min(state.progress, 1 - state.progress)) : 1;
    if (state.shot === 'book') {
      const desk = this.desk!;
      desk.read(this.camera, this.prefs.motion ? 0 : this.motionTime);
      if (this.optics && this.quality) this.optics.render(desk.scene, this.camera, state, false);
      else this.renderer.render(desk.scene, this.camera);
      return;
    }
    const outside = this.onField;
    if (outside)
      this.outdoors!.update(dt, this.motionTime, this.camera, state.progress, this.quality, this.prefs.motion);
    else {
      this.shoot(state, dt);
      this.hall.update(
        dt,
        this.motionTime,
        this.camera,
        this.quality,
        state.mood,
        state.duel?.reaction ?? 0,
        state.duel && !this.first ? this.focus.distanceTo(this.camera.position) : 0,
        state.duel?.distance
      );
      if (state.shot === 'list') {
        const watch = state.cast[1].fighter;
        this.desk!.patrolAt(state.time, watch.points.hands[1].fist, watch.yaw, this.prefs.motion);
      }
    }
    const recorded = state.shot === 'review' || state.shot === 'result' || state.shot === 'duel';
    this.debris.update(dt, this.pixelHeight, this.quality > 0 && !this.prefs.motion, recorded ? state.time : undefined);
    this.keyFrame++;
    this.shadows.start(outside);
    for (const [i, model] of this.active.entries()) {
      const a = state.cast[i],
        f = a.fighter;
      const lifted = outside ? 4 : 0;
      const close =
        f.pos
          .clone()
          .add(v(0, 1, lifted))
          .distanceTo(this.camera.position) < 1.342;
      model.group.visible = !a.invisible && (!a.extra || !close || outside);
      if (!model.group.visible) continue;
      if (outside || !a.extra || !dt || this.keyFrame % (this.quality ? 2 : 4) === 0) {
        model.showHead(!(this.first && i === 0));
        const paired = state.duel || state.shot === 'talk' || state.shot === 'home' || state.shot === 'quiet';
        model.update(f, paired && i < 2 ? state.cast[1 - i]?.fighter : undefined);
        model.group.position.z += lifted;
      }
      this.shadows.rider(f, model);
    }
    for (const [i, knife] of this.knives.entries()) {
      const a = state.duel?.loose[i];
      knife.visible = !!a;
      if (!a) continue;
      knife.position.copy(a.p);
      knife.quaternion.setFromUnitVectors(bladeUp, a.axis);
    }
    this.shadows.finish(state.duel?.loose);
    if (this.optics && this.quality && !outside) this.optics.render(this.hallScene, this.camera, state, this.first);
    else this.renderer.render(outside ? this.outdoors!.scene : this.hallScene, this.camera);
  }
}
