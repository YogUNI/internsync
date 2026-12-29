"use client";

import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import {
  Box,
  Loader2,
  Mic,
  SkipForward,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { PracticeScenario, PracticeStyle } from "@/lib/api/practice";
import type { AdaptiveReaction } from "@/lib/practice/reactions";
import type { PracticePhase } from "@/lib/practice/session-machine";
import {
  createFpsWatchdog,
  DEFAULT_AVATAR_URL,
} from "@/lib/practice/webgl-guard";
import { cn } from "@/lib/utils";

export type AvatarStage3DProps = {
  phase: PracticePhase;
  scenario: PracticeScenario;
  style: PracticeStyle;
  personaName: string;
  scenarioLabel: string;
  styleLabel: string;
  currentQuestion: string;
  streamingText: string;
  interimTranscript: string;
  turnCount: number;
  micLevel: number;
  thinkingSlow: boolean;
  reaction?: AdaptiveReaction | null;
  onSkipSpeech?: () => void;
  onFallbackTo2D: (reason: string) => void;
};

type AvatarManifest = {
  default?: string;
  scenarios?: Partial<Record<PracticeScenario, string>>;
};

const PHASE_COPY: Record<PracticePhase, { label: string; hint: string }> = {
  idle: {
    label: "Siap dimulai",
    hint: "Pilih situasi dan mulai sesi latihan.",
  },
  asking: {
    label: "Penguji berbicara",
    hint: "Dengarkan pertanyaan, atau tekan Lewati suara untuk langsung menjawab.",
  },
  waiting_for_user: {
    label: "Giliranmu menjawab",
    hint: "Tekan Spasi atau tombol mikrofon untuk bicara, atau ketik jawaban di bawah.",
  },
  listening: {
    label: "Mendengarkan jawabanmu",
    hint: "Bicara dengan tenang. Giliran otomatis selesai setelah hening 1,5 detik.",
  },
  thinking: {
    label: "Menyusun pertanyaan berikutnya",
    hint: "Penguji sedang menyiapkan tanggapan singkat atas jawabanmu.",
  },
  finished: {
    label: "Sesi selesai",
    hint: "Menyiapkan rangkuman struktur jawaban dan penyampaianmu.",
  },
};

function readTokenColor(varName: string, fallbackRgb: [number, number, number]): THREE.Color {
  if (typeof window !== "undefined") {
    const raw = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue(varName)
      .trim();
    if (raw) {
      try {
        return new THREE.Color(raw);
      } catch {
        // fall through to RGB fallback
      }
    }
  }
  return new THREE.Color().setRGB(
    fallbackRgb[0] / 255,
    fallbackRgb[1] / 255,
    fallbackRgb[2] / 255,
  );
}

async function resolveAvatarUrlForScenario(
  scenario: PracticeScenario,
  signal: AbortSignal,
): Promise<string> {
  try {
    const res = await fetch("/avatars/manifest.json", { signal, cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as AvatarManifest;
      const specialized = data.scenarios?.[scenario];
      if (typeof specialized === "string" && specialized.startsWith("/avatars/")) {
        return specialized;
      }
      if (typeof data.default === "string" && data.default.startsWith("/avatars/")) {
        return data.default;
      }
    }
  } catch {
    // Fall through cleanly to default verified CC0 avatar
  }
  return DEFAULT_AVATAR_URL;
}

function applyNaturalSeatedPose(vrm: VRM): void {
  const leftUpper = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
  const rightUpper = vrm.humanoid?.getNormalizedBoneNode("rightUpperArm");
  const leftLower = vrm.humanoid?.getNormalizedBoneNode("leftLowerArm");
  const rightLower = vrm.humanoid?.getNormalizedBoneNode("rightLowerArm");
  const leftShoulder = vrm.humanoid?.getNormalizedBoneNode("leftShoulder");
  const rightShoulder = vrm.humanoid?.getNormalizedBoneNode("rightShoulder");

  if (leftShoulder) leftShoulder.rotation.z = -0.06;
  if (rightShoulder) rightShoulder.rotation.z = 0.06;
  if (leftUpper) {
    leftUpper.rotation.z = 1.18;
    leftUpper.rotation.x = 0.14;
  }
  if (rightUpper) {
    rightUpper.rotation.z = -1.18;
    rightUpper.rotation.x = 0.14;
  }
  if (leftLower) {
    leftLower.rotation.y = 0.24;
    leftLower.rotation.x = -0.18;
  }
  if (rightLower) {
    rightLower.rotation.y = -0.24;
    rightLower.rotation.x = -0.18;
  }
}

function setVrmExpression(vrm: VRM, name: string, value: number): void {
  const mgr = vrm.expressionManager;
  if (!mgr) return;
  try {
    mgr.setValue(name, Math.max(0, Math.min(1, value)));
  } catch {
    // Expression preset may not exist on custom avatars
  }
}

export function AvatarStage3D({
  phase,
  scenario,
  style,
  personaName,
  scenarioLabel,
  styleLabel,
  currentQuestion,
  streamingText,
  interimTranscript,
  turnCount,
  micLevel,
  thinkingSlow,
  reaction = null,
  onSkipSpeech,
  onFallbackTo2D,
}: AvatarStage3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Live reactive refs read inside requestAnimationFrame without recreating WebGL context
  const phaseRef = useRef<PracticePhase>(phase);
  const micLevelRef = useRef<number>(micLevel);
  const reactionRef = useRef<AdaptiveReaction | null>(reaction);
  const fallbackRef = useRef(onFallbackTo2D);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    micLevelRef.current = micLevel;
  }, [micLevel]);
  useEffect(() => {
    reactionRef.current = reaction;
  }, [reaction]);
  useEffect(() => {
    fallbackRef.current = onFallbackTo2D;
  }, [onFallbackTo2D]);

  const [loading, setLoading] = useState(true);
  const [fpsDisplay, setFpsDisplay] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let disposed = false;
    let rafId = 0;
    let activeVrm: VRM | null = null;
    const abortCtrl = new AbortController();

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      fallbackRef.current("WebGL tidak tersedia di perangkat ini.");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = style === "ramah" ? 1.04 : style === "tegas" ? 0.96 : 1.0;

    const scene = new THREE.Scene();

    // Real physical Studio IBL via RoomEnvironment (balanced for both PBR & VRM MToon shaders)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.34;
    roomEnv.dispose();

    // 3-Point Studio Lighting calibrated to official INTERNSYNC tokens & MToon/PBR balance
    const skyColor = readTokenColor("--sky", [132, 199, 242]);
    const navyColor = readTokenColor("--navy", [13, 36, 72]);
    const navy2Color = readTokenColor("--navy-2", [22, 55, 107]);
    const cloudColor = readTokenColor("--cloud", [232, 241, 251]);

    const hemiLight = new THREE.HemisphereLight(cloudColor, navyColor, 0.38);
    hemiLight.position.set(0, 3, 0);
    scene.add(hemiLight);

    const keyColor = new THREE.Color().setRGB(
      1.0,
      style === "ramah" ? 0.96 : 0.98,
      style === "ramah" ? 0.92 : 0.97,
    );
    const keyLight = new THREE.DirectionalLight(
      keyColor,
      style === "tegas" ? 1.12 : style === "ramah" ? 0.94 : 1.02,
    );
    keyLight.position.set(1.35, 2.15, 2.35);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(
      cloudColor,
      style === "tegas" ? 0.24 : 0.38,
    );
    fillLight.position.set(-1.85, 1.45, 1.75);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
      skyColor,
      style === "tegas" ? 0.72 : 0.55,
    );
    rimLight.position.set(-0.95, 2.05, -1.65);
    scene.add(rimLight);

    // Architectural Studio Props: subtle halo ring & sleek dark interview desk surface
    const haloGeo = new THREE.RingGeometry(0.56, 0.585, 64);
    const haloMat = new THREE.MeshBasicMaterial({
      color: skyColor,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.set(0, 1.38, -0.58);
    scene.add(haloMesh);

    const deskGeo = new THREE.PlaneGeometry(3.2, 1.4);
    const deskMat = new THREE.MeshStandardMaterial({
      color: navy2Color,
      roughness: 0.28,
      metalness: 0.18,
    });
    const deskMesh = new THREE.Mesh(deskGeo, deskMat);
    deskMesh.rotation.x = -Math.PI / 2;
    deskMesh.position.set(0, 0.95, 0.35);
    scene.add(deskMesh);

    // Portrait lens camera (FOV 28° avoids wide-angle facial distortion)
    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 260);
    const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 20);
    camera.position.set(0, 1.42, 1.18);
    camera.lookAt(0, 1.36, 0);
    renderer.setSize(width, height, false);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      if (!disposed) {
        fallbackRef.current("Konteks WebGL terputus. Beralih ke tampilan 2D.");
      }
    };
    canvas.addEventListener("webglcontextlost", handleContextLost, false);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextW = Math.max(Math.round(entry.contentRect.width), 200);
        const nextH = Math.max(Math.round(entry.contentRect.height), 220);
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, nextH, false);
      }
    });
    resizeObserver.observe(container);

    // Load VRM model cleanly
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    let baseHeadY = 1.42;
    void resolveAvatarUrlForScenario(scenario, abortCtrl.signal).then((avatarUrl) => {
      if (disposed) return;
      loader.load(
        avatarUrl,
        (gltf) => {
          if (disposed) {
            VRMUtils.deepDispose(gltf.scene);
            return;
          }
          const vrm = gltf.userData.vrm as VRM | undefined;
          if (!vrm) {
            fallbackRef.current("Format berkas VRM tidak valid.");
            return;
          }

          VRMUtils.removeUnnecessaryVertices(gltf.scene);
          VRMUtils.rotateVRM0(vrm);
          applyNaturalSeatedPose(vrm);

          // Avoid frustum culling flicker on skinned meshes
          vrm.scene.traverse((obj) => {
            obj.frustumCulled = false;
          });

          scene.add(vrm.scene);
          vrm.update(0);

          // Auto-frame portrait camera with comfortable studio headroom above hair
          const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
          if (headNode) {
            const headPos = new THREE.Vector3();
            headNode.getWorldPosition(headPos);
            baseHeadY = headPos.y;
            camera.position.set(0, baseHeadY - 0.01, 1.38);
            camera.lookAt(0, baseHeadY - 0.05, 0);
            haloMesh.position.set(0, baseHeadY - 0.05, -0.58);
            deskMesh.position.set(0, baseHeadY - 0.52, 0.35);
          }

          activeVrm = vrm;
          setLoading(false);
        },
        undefined,
        () => {
          if (!disposed) {
            fallbackRef.current("Model 3D belum berhasil dimuat. Beralih ke tampilan 2D.");
          }
        },
      );
    });

    // Animation loop + sustained FPS watchdog (< 20 fps for 3s -> auto-fallback to 2D)
    const watchdog = createFpsWatchdog({ minFps: 20, sustainMs: 3000 });
    let lastTime = performance.now();
    let elapsed = 0;
    let nextBlinkAt = 3.2;
    let blinkProgress = -1;
    let fpsUpdateAcc = 0;

    const animate = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);

      const deltaMs = now - lastTime;
      lastTime = now;
      const delta = Math.min(deltaMs / 1000, 0.1);
      elapsed += delta;

      if (activeVrm) {
        const sample = watchdog.sample(deltaMs);
        fpsUpdateAcc += deltaMs;
        if (fpsUpdateAcc >= 1000) {
          fpsUpdateAcc = 0;
          setFpsDisplay(Math.round(sample.fps));
        }
        if (sample.degraded) {
          fallbackRef.current(
            "Performa 3D di bawah 20 fps. Beralih otomatis ke tampilan 2D agar tetap lancar.",
          );
          return;
        }

        const curPhase = phaseRef.current;
        const curMic = micLevelRef.current;
        const curReaction = reactionRef.current;

        if (!prefersReduced) {
          // Gentle chest breathing (4.2s sine cycle)
          const chest = activeVrm.humanoid?.getNormalizedBoneNode("chest");
          if (chest) {
            chest.rotation.x = Math.sin(elapsed * 1.5) * 0.018;
          }

          // Natural head motion per session phase & adaptive reaction
          const head = activeVrm.humanoid?.getNormalizedBoneNode("head");
          if (head) {
            let targetX = 0;
            let targetY = Math.sin(elapsed * 0.45) * 0.035;
            let targetZ = 0;

            if (curPhase === "listening") {
              targetX = Math.sin(elapsed * 2.4) * (0.035 + curMic * 0.03);
            } else if (curPhase === "asking") {
              targetX = Math.sin(elapsed * 3.1) * 0.025;
            } else if (curPhase === "thinking") {
              targetZ = 0.085;
              targetY = -0.06;
            }

            if (curReaction) {
              if (curReaction.expression === "raised_brow_tilt") targetZ = -0.09;
              if (curReaction.expression === "curious_tilt") targetZ = 0.1;
              if (curReaction.expression === "curious_brow") targetX = -0.04;
              if (curReaction.expression === "patient_nod") {
                targetX = Math.sin(elapsed * 2.1) * 0.055;
              }
            }

            const lerpFactor = Math.min(1, delta * 5.5);
            head.rotation.x += (targetX - head.rotation.x) * lerpFactor;
            head.rotation.y += (targetY - head.rotation.y) * lerpFactor;
            head.rotation.z += (targetZ - head.rotation.z) * lerpFactor;
          }

          // Natural random blink every 3.0–5.5s
          if (elapsed >= nextBlinkAt && blinkProgress < 0) {
            blinkProgress = 0;
            nextBlinkAt = elapsed + 3.0 + ((Math.sin(elapsed * 12.9898) + 1) * 1.25);
          }
          if (blinkProgress >= 0) {
            blinkProgress += delta * 6.5;
            const blinkVal =
              blinkProgress <= 1 ? blinkProgress : Math.max(0, 2 - blinkProgress);
            setVrmExpression(activeVrm, "blink", blinkVal);
            if (blinkProgress >= 2) {
              blinkProgress = -1;
              setVrmExpression(activeVrm, "blink", 0);
            }
          }

          // Baseline talking mouth movement during asking (upgraded to vowel sync in E2.2)
          const talkWeight =
            curPhase === "asking"
              ? Math.max(0, Math.sin(elapsed * 13) * 0.35 + Math.sin(elapsed * 7.3) * 0.25 + 0.25)
              : 0;
          setVrmExpression(activeVrm, "aa", talkWeight);
          setVrmExpression(
            activeVrm,
            "happy",
            curPhase === "waiting_for_user" || curPhase === "finished" ? 0.24 : 0.08,
          );
          setVrmExpression(
            activeVrm,
            "surprised",
            curReaction?.expression === "raised_brow_tilt" ? 0.3 : 0,
          );

          // Micro camera breath for subtle cinema presence
          camera.position.x = Math.sin(elapsed * 0.35) * 0.012;
          camera.lookAt(0, baseHeadY - 0.05, 0);
        }

        activeVrm.update(delta);
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      abortCtrl.abort();
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      if (activeVrm) {
        scene.remove(activeVrm.scene);
        VRMUtils.deepDispose(activeVrm.scene);
      }
      haloGeo.dispose();
      haloMat.dispose();
      deskGeo.dispose();
      deskMat.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [scenario, style]);

  const statusInfo = PHASE_COPY[phase];
  const captionText =
    phase === "thinking" && streamingText.trim().length > 0
      ? streamingText
      : currentQuestion;
  const clampedLevel = Math.max(0, Math.min(1, micLevel));
  const meterBars = [0.2, 0.4, 0.6, 0.8, 0.95];

  return (
    <section
      aria-label="Panggung penguji virtual 3D"
      data-testid="avatar-stage-3d"
      className="relative overflow-hidden rounded-[28px] bg-navy p-5 text-white shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill bg-sky px-2.5 py-1 font-mono text-xs font-semibold text-navy">
            {phase === "listening" ? (
              <Mic className="size-3.5" aria-hidden="true" />
            ) : phase === "asking" ? (
              <Volume2 className="size-3.5" aria-hidden="true" />
            ) : (
              <Sparkles className="size-3.5" aria-hidden="true" />
            )}
            {statusInfo.label}
          </span>
          <span className="font-mono text-xs text-cloud">
            {scenarioLabel} · {styleLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-pill border border-white/15 bg-navy-2/80 px-2.5 py-0.5 font-mono text-xs text-sky">
            <Box className="size-3" aria-hidden="true" />
            3D VRM{fpsDisplay ? ` · ${fpsDisplay} fps` : ""}
          </span>
          <span className="font-mono text-xs text-sky">
            Pertanyaan {Math.min(turnCount + 1, 3)} / 3
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-4">
        {/* Studio PBR 3D Video-Interview Viewport */}
        <div className="flex flex-col items-center gap-2.5">
          <div
            ref={containerRef}
            data-phase={phase}
            data-reaction={reaction?.kind ?? "none"}
            className={cn(
              "relative h-[280px] w-full overflow-hidden rounded-[22px] border bg-gradient-to-b from-navy-2 via-navy to-navy-2/95 transition-colors sm:h-[340px]",
              phase === "listening"
                ? "border-ok/80"
                : phase === "asking"
                  ? "border-sky/80"
                  : phase === "thinking"
                    ? "border-warn/80"
                    : "border-white/15",
            )}
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`Karakter 3D ${personaName} dalam status ${statusInfo.label}${reaction ? `, ${reaction.label}` : ""}`}
              className="block size-full"
            />
            {loading ? (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-navy/80 text-center"
              >
                <Loader2
                  className="size-6 animate-spin text-sky"
                  aria-hidden="true"
                />
                <span className="font-mono text-xs text-cloud">
                  Memuat karakter 3D...
                </span>
              </div>
            ) : null}

            {/* Subtle studio live corner pill */}
            <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 flex items-center justify-between gap-2">
              <span className="truncate rounded-pill bg-navy/75 px-2.5 py-1 font-head text-xs font-semibold text-white">
                {personaName}
              </span>
              {reaction ? (
                <span
                  data-testid="practice-reaction-badge"
                  className="shrink-0 rounded-pill border border-sky/40 bg-navy/85 px-2.5 py-0.5 font-mono text-xs text-sky"
                >
                  {reaction.label}
                </span>
              ) : null}
            </div>
          </div>

          <div
            role="meter"
            aria-label="Level suara mikrofon"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clampedLevel * 100)}
            className="flex h-5 items-end justify-center gap-1"
          >
            {meterBars.map((threshold, idx) => {
              const active =
                phase === "listening"
                  ? clampedLevel >= threshold * 0.65
                  : phase === "asking"
                    ? idx % 2 === 0
                    : false;
              return (
                <span
                  key={threshold}
                  className={cn(
                    "w-1.5 rounded-pill transition-all duration-150",
                    active ? "h-4 bg-sky" : "h-1.5 bg-white/20",
                  )}
                />
              );
            })}
          </div>
        </div>

        {/* Question Caption & Live Feedback Panel */}
        <div className="flex min-w-0 flex-col gap-3">
          <div
            aria-live="polite"
            className="rounded-md border border-white/15 bg-navy-2 p-4"
          >
            <p className="font-mono text-xs text-sky">Pertanyaan penguji</p>
            <p
              data-testid="practice-caption"
              className="mt-1.5 font-body text-base leading-relaxed text-white"
            >
              {captionText || "Menyiapkan pertanyaan pertama..."}
            </p>
            {phase === "thinking" && thinkingSlow && !streamingText ? (
              <p className="mt-2 font-body text-xs text-cloud">
                Respon agak lama dari biasanya. Pertanyaan teks akan segera tampil.
              </p>
            ) : null}
          </div>

          {reaction?.cue ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="practice-reaction-cue"
              className="rounded-xl border border-sky/35 bg-navy-2/90 px-4 py-3"
            >
              <p className="font-mono text-xs text-sky">
                Isyarat penyampaian · {reaction.label}
              </p>
              <p className="mt-1 font-body text-sm leading-relaxed text-cloud">
                {reaction.cue}
              </p>
            </div>
          ) : null}

          {phase === "listening" ? (
            <div
              aria-live="polite"
              className="rounded-md border border-sky/40 bg-navy-2/80 px-4 py-3"
            >
              <p className="font-mono text-xs text-sky">Transkrip sementara</p>
              <p className="mt-1 font-body text-sm leading-relaxed text-cloud">
                {interimTranscript.trim() || "Mulai berbicara sekarang..."}
              </p>
            </div>
          ) : (
            <p className="font-body text-xs leading-relaxed text-cloud">
              {statusInfo.hint}
            </p>
          )}

          {phase === "asking" && onSkipSpeech ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onSkipSpeech}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-white/25 bg-navy-2 px-4 font-body text-sm font-semibold text-white transition-colors hover:border-sky"
              >
                <SkipForward className="size-4" aria-hidden="true" />
                Lewati suara & langsung jawab
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
