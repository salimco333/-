import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Bone,
  CheckCircle2,
  Loader2,
  Maximize2,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { buildRafiqaAvatar } from '../motion/buildRafiqaAvatar';
import { loadExternalRealisticAvatar } from '../motion/loadExternalAvatar';
import {
  clearCustomAvatar,
  loadCustomAvatar,
  saveCustomAvatar,
} from '../motion/avatarStorage';
import { MotionEngine } from '../motion/motionEngine';
import type { AvatarRig, ExternalAvatarMeta } from '../motion/ikSolver';
import type { MotionExecutionStatus, MotionPlan } from '../motion/types';

export type CameraPreset = 'full' | 'upper' | 'face';

// Bundled realistic default avatar (Microsoft Rocketbox Female_Adult_15,
// MIT; see THIRD_PARTY_NOTICES.md). Served from public/ so it works
// offline and in production builds without an external dependency.
const DEFAULT_AVATAR_FILE_NAME = 'Female_Adult_15.mid.glb';
const DEFAULT_AVATAR_URL = `${import.meta.env.BASE_URL}avatars/${DEFAULT_AVATAR_FILE_NAME}`;

async function loadDefaultRealisticAvatar() {
  const response = await fetch(DEFAULT_AVATAR_URL);
  if (!response.ok) {
    throw new Error(`تعذّر تحميل الشخصية الواقعية الافتراضية (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  return loadExternalRealisticAvatar(DEFAULT_AVATAR_FILE_NAME, buffer);
}

export interface Rafiqa3DHandle {
  executePlan: (plan: MotionPlan) => MotionExecutionStatus;
  stopAndReturnToIdle: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
}

interface Rafiqa3DViewportProps {
  isSpeaking: boolean;
  isListening: boolean;
  speechLevel: number;
  speechLevelRef?: { current: number };
  onMotionStatus?: (status: MotionExecutionStatus) => void;
}

function getCameraPresets(headY = 1.53): Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> {
  const scale = THREE.MathUtils.clamp(headY / 1.53, 0.85, 1.15);
  return {
    full: { pos: [0, 1.05 * scale, 3.35], target: [0, 0.88 * scale, 0] },
    upper: { pos: [0, 1.38 * scale, 1.55], target: [0, 1.28 * scale, 0] },
    face: { pos: [0, headY + 0.04, 0.82], target: [0, headY, 0] },
  };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Rafiqa3DViewport = forwardRef<Rafiqa3DHandle, Rafiqa3DViewportProps>(
  function Rafiqa3DViewport({ isSpeaking, isListening, speechLevel, speechLevelRef, onMotionStatus }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const engineRef = useRef<MotionEngine | null>(null);
    const rigRef = useRef<AvatarRig | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const headYRef = useRef<number>(1.53);

    const camTransitionRef = useRef<{
      active: boolean;
      pos: THREE.Vector3;
      target: THREE.Vector3;
    }>({
      active: false,
      pos: new THREE.Vector3(0, 1.05, 3.35),
      target: new THREE.Vector3(0, 0.88, 0),
    });

    const propsRef = useRef({ isSpeaking, isListening, speechLevel, speechLevelRef, onMotionStatus });
    useEffect(() => {
      propsRef.current = { isSpeaking, isListening, speechLevel, speechLevelRef, onMotionStatus };
    }, [isSpeaking, isListening, speechLevel, speechLevelRef, onMotionStatus]);

    const [activePreset, setActivePreset] = useState<CameraPreset>('full');
    const [showSkeleton, setShowSkeleton] = useState(false);
    const [showImportPanel, setShowImportPanel] = useState(false);
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    const [isLoadingModel, setIsLoadingModel] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);
    const [customMeta, setCustomMeta] = useState<ExternalAvatarMeta | null>(null);
    const [isDefaultAvatar, setIsDefaultAvatar] = useState(false);

    const [status, setStatus] = useState<MotionExecutionStatus>({
      active: false,
      planId: null,
      summaryAr: '',
      currentStepLabelAr: '',
      stepIndex: 0,
      totalSteps: 0,
      progress: 0,
      priority: 'idle',
      supported: true,
      limitationAr: null,
      clampedCount: 0,
    });

    const swapRig = useCallback((nextRig: AvatarRig, meta: ExternalAvatarMeta | null, isDefault = false) => {
      const scene = sceneRef.current;
      if (!scene) {
        nextRig.dispose();
        return;
      }

      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
      }

      rigRef.current = nextRig;
      scene.add(nextRig.root);

      const syncDots = nextRig.skeletonHelper.userData.syncDots as (() => void) | undefined;
      nextRig.skeletonHelper.visible = showSkeleton;
      if (syncDots) syncDots();

      const nextEngine = new MotionEngine(nextRig, (nextStatus) => {
        setStatus(nextStatus);
        propsRef.current.onMotionStatus?.(nextStatus);
      });
      engineRef.current = nextEngine;
      setCustomMeta(meta);
      setIsDefaultAvatar(isDefault);

      headYRef.current = nextRig.getHeadWorldY ? nextRig.getHeadWorldY() : 1.53;
      const presets = getCameraPresets(headYRef.current);
      camTransitionRef.current = {
        active: true,
        pos: new THREE.Vector3(...presets[activePreset].pos),
        target: new THREE.Vector3(...presets[activePreset].target),
      };
    }, [activePreset, showSkeleton]);

    const handleLoadAvatarBuffer = useCallback(
      async (fileName: string, buffer: ArrayBuffer, persist: boolean) => {
        setIsLoadingModel(true);
        setImportError(null);
        try {
          const { rig, meta } = await loadExternalRealisticAvatar(fileName, buffer);
          if (meta.mappedBonesCount < 4) {
            rig.dispose();
            throw new Error(
              'الملف لا يحتوي على هيكل عظمي بشري متوافق (Humanoid Rig). يرجى استخدام ملف VRM أو GLB بهيكل عظمي كامل.'
            );
          }
          swapRig(rig, meta);
          if (persist) {
            await saveCustomAvatar(fileName, buffer);
          }
          setShowImportPanel(false);
        } catch (err) {
          setImportError(
            err instanceof Error
              ? err.message
              : 'تعذّر قراءة ملف المجسم ثلاثي الأبعاد. تأكد أنه بصيغة .vrm أو .glb أو .gltf صالحة.'
          );
        } finally {
          setIsLoadingModel(false);
        }
      },
      [swapRig]
    );

    const handleFileSelected = useCallback(
      async (file: File | null | undefined) => {
        if (!file) return;
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.vrm') && !lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
          setImportError('يرجى اختيار ملف مجسم بصيغة .vrm أو .glb أو .gltf فقط.');
          setShowImportPanel(true);
          return;
        }
        if (file.size > 120 * 1024 * 1024) {
          setImportError('حجم الملف كبير جداً (الحد الأقصى 120 ميجابايت).');
          setShowImportPanel(true);
          return;
        }
        const buffer = await file.arrayBuffer();
        await handleLoadAvatarBuffer(file.name, buffer, true);
      },
      [handleLoadAvatarBuffer]
    );

    const handleResetToDefault = useCallback(async () => {
      await clearCustomAvatar();
      setImportError(null);
      setIsLoadingModel(true);
      try {
        const { rig, meta } = await loadDefaultRealisticAvatar();
        if (meta.mappedBonesCount < 4) {
          rig.dispose();
          throw new Error('الشخصية الواقعية الافتراضية غير متوافقة مع محرك الحركة.');
        }
        swapRig(rig, meta, true);
      } catch {
        // Procedural avatar remains the last-resort fallback.
        swapRig(buildRafiqaAvatar(), null);
      } finally {
        setIsLoadingModel(false);
      }
    }, [swapRig]);

    const handleSelectPreset = useCallback((preset: CameraPreset) => {
      const presets = getCameraPresets(headYRef.current);
      const p = presets[preset];
      setActivePreset(preset);
      camTransitionRef.current = {
        active: true,
        pos: new THREE.Vector3(...p.pos),
        target: new THREE.Vector3(...p.target),
      };
    }, []);

    useImperativeHandle(ref, () => ({
      executePlan: (plan: MotionPlan) => {
        if (!engineRef.current) return status;
        return engineRef.current.executePlan(plan);
      },
      stopAndReturnToIdle: () => {
        engineRef.current?.stopAndReturnToIdle();
      },
      setCameraPreset: (preset: CameraPreset) => {
        handleSelectPreset(preset);
      },
    }));

    useEffect(() => {
      if (!rigRef.current) return;
      rigRef.current.skeletonHelper.visible = showSkeleton;
      const syncDots = rigRef.current.skeletonHelper.userData.syncDots as (() => void) | undefined;
      if (syncDots) syncDots();
    }, [showSkeleton]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const width = Math.max(100, container.clientWidth);
      const height = Math.max(100, container.clientHeight);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x09080f);
      scene.fog = new THREE.FogExp2(0x09080f, 0.12);
      sceneRef.current = scene;

      const initialPresets = getCameraPresets(1.53);
      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
      camera.position.set(...initialPresets.full.pos);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      // Balanced studio light rig tuned for both photorealistic PBR skin/hair GLB/VRM and built-in rig
      const hemi = new THREE.HemisphereLight(0xf3ecff, 0x241d31, 0.92);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.05);
      keyLight.position.set(2.4, 3.8, 3.4);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      const d = 2.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d * 1.4;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xd9d2f7, 0.92);
      fillLight.position.set(-2.6, 2.1, 2.3);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xb292ff, 1.35);
      rimLight.position.set(-1.6, 2.6, -2.5);
      scene.add(rimLight);

      // Expanded Studio Floor & Matte Grounding Dais (y = 0)
      const daisGeo = new THREE.CylinderGeometry(1.38, 1.46, 0.04, 64);
      const daisMat = new THREE.MeshStandardMaterial({
        color: 0x141020,
        roughness: 0.88,
        metalness: 0.08,
      });
      const dais = new THREE.Mesh(daisGeo, daisMat);
      dais.position.y = -0.02;
      dais.receiveShadow = true;
      scene.add(dais);

      const ringGeo = new THREE.RingGeometry(1.18, 1.198, 72);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.002;
      scene.add(ring);

      const shadowTex = createContactShadowTexture();
      const shadowPlaneGeo = new THREE.PlaneGeometry(1.65, 1.65);
      const shadowPlaneMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
      });
      const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.003;
      scene.add(shadowPlane);

      const floorGeo = new THREE.CircleGeometry(14, 48);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x0b0912,
        roughness: 0.95,
        metalness: 0.0,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.041;
      floor.receiveShadow = true;
      scene.add(floor);

      // Start with the procedural rig immediately as a fallback, then swap in
      // the saved custom avatar or the bundled realistic default.
      const rig = buildRafiqaAvatar();
      rigRef.current = rig;
      scene.add(rig.root);

      const engine = new MotionEngine(rig, (nextStatus) => {
        setStatus(nextStatus);
        propsRef.current.onMotionStatus?.(nextStatus);
      });
      engineRef.current = engine;

      let disposed = false;

      // A saved custom avatar wins; otherwise load the bundled realistic
      // Rocketbox default. The procedural rig above stays visible until a
      // realistic model is ready, and remains the fallback on any failure.
      void (async () => {
        setIsLoadingModel(true);
        try {
          const stored = await loadCustomAvatar().catch(() => null);
          if (disposed) return;
          let loaded: Awaited<ReturnType<typeof loadExternalRealisticAvatar>> | null = null;
          let isDefault = false;
          if (stored) {
            try {
              loaded = await loadExternalRealisticAvatar(stored.fileName, stored.data);
            } catch {
              loaded = null;
            }
          }
          if (!loaded || loaded.meta.mappedBonesCount < 4) {
            loaded?.rig.dispose();
            loaded = await loadDefaultRealisticAvatar();
            isDefault = true;
          }
          if (disposed) {
            loaded.rig.dispose();
            return;
          }
          if (loaded.meta.mappedBonesCount < 4) {
            loaded.rig.dispose();
            return;
          }
          if (rigRef.current) {
            scene.remove(rigRef.current.root);
            rigRef.current.dispose();
          }
          rigRef.current = loaded.rig;
          scene.add(loaded.rig.root);
          engineRef.current = new MotionEngine(loaded.rig, (nextStatus) => {
            setStatus(nextStatus);
            propsRef.current.onMotionStatus?.(nextStatus);
          });
          headYRef.current = loaded.rig.getHeadWorldY ? loaded.rig.getHeadWorldY() : 1.53;
          setCustomMeta(loaded.meta);
          setIsDefaultAvatar(isDefault);
          const presets = getCameraPresets(headYRef.current);
          camTransitionRef.current = {
            active: true,
            pos: new THREE.Vector3(...presets.full.pos),
            target: new THREE.Vector3(...presets.full.target),
          };
        } catch {
          // Keep the procedural fallback if the realistic model cannot load.
        } finally {
          if (!disposed) setIsLoadingModel(false);
        }
      })();

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...initialPresets.full.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = true;
      controls.minDistance = 0.55;
      controls.maxDistance = 6.0;
      controls.maxPolarAngle = Math.PI * 0.52;
      controls.minPolarAngle = 0.25;
      controls.update();

      const cancelTransition = () => {
        camTransitionRef.current.active = false;
      };
      controls.addEventListener('start', cancelTransition);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const clock = new THREE.Clock();
      let frameId = 0;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl.fenceSync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const syncState = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (syncState === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const dt = Math.min(0.05, clock.getDelta());

        if (camTransitionRef.current.active) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransitionRef.current.pos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransitionRef.current.pos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransitionRef.current.pos.z, 7, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransitionRef.current.target.x, 7, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransitionRef.current.target.y, 7, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransitionRef.current.target.z, 7, dt);

          const distPos = camera.position.distanceTo(camTransitionRef.current.pos);
          const distTgt = controls.target.distanceTo(camTransitionRef.current.target);
          if (distPos < 0.008 && distTgt < 0.008) {
            camTransitionRef.current.active = false;
          }
        }

        engineRef.current?.update(dt, {
          isSpeaking: propsRef.current.isSpeaking,
          isListening: propsRef.current.isListening,
          speechLevel: propsRef.current.speechLevelRef?.current ?? propsRef.current.speechLevel,
        });

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      tick();

      const ro = new ResizeObserver((entries) => {
        if (disposed) return;
        const entry = entries[0];
        if (!entry) return;
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      ro.observe(container);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        ro.disconnect();
        controls.removeEventListener('start', cancelTransition);
        controls.dispose();
        rigRef.current?.dispose();
        daisGeo.dispose();
        daisMat.dispose();
        ringGeo.dispose();
        ringMat.dispose();
        shadowPlaneGeo.dispose();
        shadowPlaneMat.dispose();
        shadowTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        sceneRef.current = null;
        rigRef.current = null;
        engineRef.current = null;
      };
    }, []);

    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(true);
    };

    const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      void handleFileSelected(file);
    };

    const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      void handleFileSelected(file);
    };

    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative w-full h-full rounded-[28px] overflow-hidden bg-[#09080f] border border-violet-300/18 shadow-2xl shadow-black/55"
      >
        {/* Hidden VRM/GLB/GLTF file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".vrm,.glb,.gltf"
          onChange={handleInputChange}
          className="hidden"
          aria-label="تحميل مجسم بشري ثلاثي الأبعاد بصيغة VRM أو GLB"
        />

        {/* Isolated WebGL mount container */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* Top controls bar (solid rgba, NO backdrop-blur over WebGL) */}
        <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-xl bg-[#120f1f]/90 border border-violet-300/14">
            {([
              { id: 'full', label: 'كامل' },
              { id: 'upper', label: 'علوي' },
              { id: 'face', label: 'الوجه' },
            ] as const).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p.id)}
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activePreset === p.id
                    ? 'bg-violet-600 text-white'
                    : 'text-[#b7b1cb] hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowImportPanel((v) => !v)}
              title="استيراد شخصية بشرية واقعية بصيغة VRM أو GLB"
              className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                customMeta || showImportPanel
                  ? 'bg-violet-600/90 border-violet-300/45 text-white'
                  : 'bg-[#120f1f]/90 border-violet-300/14 text-[#e2dbf7] hover:text-white hover:border-violet-300/35'
              }`}
            >
              {isLoadingModel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{customMeta ? customMeta.format : 'VRM / GLB'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSkeleton((s) => !s)}
              title="إظهار أو إخفاء الهيكل العظمي"
              aria-label="إظهار أو إخفاء الهيكل العظمي"
              className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                showSkeleton
                  ? 'bg-violet-600/85 border-violet-300/40 text-white'
                  : 'bg-[#120f1f]/90 border-violet-300/14 text-[#b7b1cb] hover:text-white'
              }`}
            >
              <Bone className="w-3.5 h-3.5" />
              <span>الهيكل</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectPreset('full')}
              title="إعادة ضبط الكاميرا"
              aria-label="إعادة ضبط الكاميرا"
              className="min-h-[34px] min-w-[34px] rounded-xl bg-[#120f1f]/90 border border-violet-300/14 text-[#b7b1cb] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {activePreset === 'full' ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Drag-and-drop overlay */}
        {isDraggingFile && (
          <div className="absolute inset-0 z-30 bg-[#0d0a1a]/92 border-2 border-dashed border-violet-400 rounded-[28px] flex flex-col items-center justify-center gap-2 text-center px-6 pointer-events-none">
            <Upload className="w-8 h-8 text-violet-300" />
            <p className="text-sm font-medium text-white">أفلِت ملف الشخصية الواقعية هنا</p>
            <p className="text-xs text-[#b7b1cb]">يدعم صيغ .vrm و .glb و .gltf مع ربط تلقائي للعظام والشفاه</p>
          </div>
        )}

        {/* Realistic Avatar Import Panel (solid opaque background, NO blur over WebGL) */}
        {showImportPanel && (
          <div className="absolute inset-x-3 top-14 z-20 rounded-2xl bg-[#141122] border border-violet-300/25 shadow-2xl p-4 text-right space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  تحميل شخصية بشرية واقعية (VRM / GLB)
                </h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#b7b1cb]">
                  الشخصية الافتراضية الآن بشرية واقعية. ويمكنك استبدالها فوراً بأي أفاتار واقعية بصيغة
                  <span dir="ltr" className="mx-1 text-violet-200 font-mono">.vrm / .glb / .gltf</span>
                  ويُحفظ محلياً في متصفحك تلقائياً مع ربط العظام والشفاه وتعابير الوجه.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportPanel(false)}
                aria-label="إغلاق لوحة استيراد المجسم"
                className="p-1 rounded-lg text-[#9b93b5] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {customMeta && (
              <div className="rounded-xl bg-emerald-950/45 border border-emerald-400/25 px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-emerald-100 truncate">
                      {isDefaultAvatar ? 'الشخصية الواقعية الافتراضية' : customMeta.fileName}
                    </p>
                    <p className="text-[10px] text-emerald-200/80 mt-0.5">
                      {customMeta.format} · {customMeta.mappedBonesCount} مفصل مربوط ·{' '}
                      {customMeta.expressionsCount + customMeta.morphsCount} تعبير وجه
                      {customMeta.hasSpringBones ? ' · فيزياء الشعر مفعّلة' : ''}
                    </p>
                  </div>
                </div>
                {!isDefaultAvatar && (
                <button
                  type="button"
                  onClick={() => void handleResetToDefault()}
                  className="min-h-[30px] px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-100 text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>الافتراضي</span>
                </button>
                )}
              </div>
            )}

            <div className="rounded-xl bg-[#0e0b1a] border border-violet-300/12 px-3 py-2.5 text-[11px] leading-relaxed text-[#c6c0dc] space-y-1">
              <p className="font-medium text-violet-200">
                لاستخدام شخصية أخرى من جهازك:
              </p>
              <p>
                1. جهّز مجسماً بشرياً مهيكلاً مع مزامنة شفاه (ARKit / Visemes)
                من أي أداة توليد أو تحرير ثلاثي الأبعاد تفضّلها.
              </p>
              <p>
                2. صدّر الملف بصيغة <span dir="ltr" className="text-white">.glb</span> أو{' '}
                <span dir="ltr" className="text-white">.vrm</span> ثم اختره بالأسفل أو اسحبه مباشرة
                فوق شاشة العرض.
              </p>
            </div>

            {importError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-950/60 border border-rose-400/30 px-3 py-2 text-[11px] text-rose-100"
              >
                {importError}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isLoadingModel}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 min-h-[38px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isLoadingModel ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جارٍ تحميل وربط العظام...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>اختر ملف .vrm أو .glb من جهازك</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Active Motion Status HUD strip (static typography, no pulsing dots, no blur) */}
        {(status.active || status.limitationAr) && (
          <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex flex-col gap-1.5">
            <div className="pointer-events-auto rounded-xl bg-[#120f1f]/92 border border-violet-300/20 px-3.5 py-2.5 text-right">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <User className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                  <p className="text-xs font-medium text-white truncate">
                    {status.summaryAr || status.currentStepLabelAr}
                  </p>
                </div>
                {status.active && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.stopAndReturnToIdle()}
                    title="إيقاف الحركة والعودة للوضع الطبيعي"
                    className="min-h-[26px] px-2 rounded-lg bg-white/8 hover:bg-rose-500/25 text-[11px] text-[#d6d0e8] hover:text-rose-100 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>إيقاف</span>
                  </button>
                )}
              </div>

              {status.active && status.totalSteps > 0 && (
                <div className="mt-2">
                  <div className="flex items-center justify-between text-[11px] text-[#a69fbd] mb-1">
                    <span className="truncate">{status.currentStepLabelAr}</span>
                    <span className="tabular-nums shrink-0">
                      {status.stepIndex}/{status.totalSteps}
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-violet-500 transition-all duration-100"
                      style={{ width: `${Math.round(status.progress * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {status.limitationAr && (
                <p className="mt-1.5 text-[11px] text-amber-200 leading-relaxed">
                  {status.limitationAr}
                </p>
              )}

              {status.clampedCount > 0 && (
                <p className="mt-1 text-[10px] text-[#9b93b5]">
                  تم ضبط {status.clampedCount} زاوية تلقائياً ضمن الحدود الفيزيائية الآمنة للمفاصل.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);
