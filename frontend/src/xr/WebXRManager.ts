import * as THREE from "three";

export class WebXRManager {
  private session: XRSession | null = null;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private marker: THREE.Mesh | null = null;
  private reticle: THREE.Mesh | null = null;

  // ── Hit-test state ──────────────────────────────────────────────────────────
  private hitTestSource: XRHitTestSource | null = null;
  private latestHitResult: XRHitTestResult | null = null;

  // ── Label chosen by React before/during the session ────────────────────────
  private currentLabel: string = "";

  // ── Diagnostic throttle: log hit-test results at most once per second ───────
  private _lastHitLog = 0;

  /** Called by React to set which label should be stamped on the next tap. */
  public setCurrentLabel(label: string): void {
    this.currentLabel = label;
    console.log(`🏷️  Current label set to: "${label}"`);
  }

  async startAR() {
    if (!navigator.xr) {
      alert("WebXR not supported");
      return;
    }

    const supported = await navigator.xr.isSessionSupported("immersive-ar");

    if (!supported) {
      alert("Immersive AR not supported");
      return;
    }

    // Prevent starting multiple sessions
    if (this.session) {
      return;
    }

    // ---------- THREE ----------

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.01,
      20
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
    });

    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.renderer.xr.enabled = true;

    document.body.appendChild(this.renderer.domElement);

    // ---------- XR ----------

    // NOTE: "hit-test" moved to optionalFeatures.
    // Keeping it in requiredFeatures causes session failure on some Android
    // devices / browsers that advertise hit-test support but reject it as
    // required.  optionalFeatures lets the session start regardless; we check
    // for hitTestSource creation success separately.
    this.session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["local"],
      optionalFeatures: ["hit-test"],
    });

    this.renderer.xr.setReferenceSpaceType("local");

    await this.renderer.xr.setSession(this.session);

    console.log("✅ AR Session Started");

    // ── Reticle: shows on detected surfaces so the user knows where to tap ─────
    const reticleGeo = new THREE.RingGeometry(0.05, 0.07, 32);
    // Rotate flat to lie on the floor/surface
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.reticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    // ── Create the hit-test source using the viewer reference space ───────────
    // DIAGNOSTIC: check whether the session actually granted hit-test
    const sessionFeatures = (this.session as any).enabledFeatures as string[] | undefined;
    console.log("🔍 [DIAG] Enabled session features:", sessionFeatures ?? "(not exposed by UA)");

    if (typeof this.session.requestHitTestSource !== "function") {
      console.error("❌ [DIAG] requestHitTestSource is NOT available on this session.",
        "Hit-test was likely not granted as an optional feature.");
    } else {
      try {
        const viewerSpace = await this.session.requestReferenceSpace("viewer");
        console.log("🔍 [DIAG] viewer reference space obtained:", viewerSpace);

        this.hitTestSource = await this.session.requestHitTestSource({ space: viewerSpace });
        console.log("🎯 [DIAG] Hit-test source created successfully:", this.hitTestSource);
      } catch (err) {
        console.error("❌ [DIAG] Failed to create hit-test source:", err);
      }
    }

    // ── Listen for tap / select events ───────────────────────────────────────
    // FIX: use ev.frame (the live XRFrame at tap time) to query hit-test
    // results fresh, rather than relying solely on the cached latestHitResult
    // from the previous animation frame. This is the most reliable approach.
    this.session.addEventListener("select", (ev: XRInputSourceEvent) => {
      console.log("👆 [DIAG] select event fired", ev);

      // Refresh hit result using the event's own active frame
      if (this.hitTestSource && ev.frame) {
        const freshResults = ev.frame.getHitTestResults(this.hitTestSource);
        console.log(`👆 [DIAG] Fresh hit results from event.frame: ${freshResults.length}`);
        if (freshResults.length > 0) {
          this.latestHitResult = freshResults[0];
        }
        // Don't null-out latestHitResult if freshResults is empty —
        // fall through to the cached value or the camera fallback below
      }

      this.handleSelect(ev.frame);
    });

    // ── Animation loop: render + update latest hit result every frame ─────────
    this.renderer.setAnimationLoop((_timestamp, frame) => {
      if (!frame) {
        // DIAGNOSTIC: frame is null – this should not normally happen inside
        // an immersive session's animation loop.
        console.warn("⚠️  [DIAG] Animation loop called with null frame");
        this.latestHitResult = null;
      } else if (!this.hitTestSource) {
        // DIAGNOSTIC: hit-test source was never created (see startup logs)
        const now = performance.now();
        if (now - this._lastHitLog > 2000) {
          console.warn("⚠️  [DIAG] hitTestSource is null – hit-test source was not created");
          this._lastHitLog = now;
        }
        this.latestHitResult = null;
      } else {
        const results = frame.getHitTestResults(this.hitTestSource);

        // DIAGNOSTIC: throttled log of raw result count
        const now = performance.now();
        if (now - this._lastHitLog > 1000) {
          console.log(`🔍 [DIAG] Hit-test results this frame: ${results.length}`,
            results.length > 0 ? results[0] : "(none)");
          this._lastHitLog = now;
        }

        if (results.length > 0) {
          // DIAGNOSTIC: log the first time a surface is detected
          if (!this.latestHitResult) {
            console.log("✅ [DIAG] Surface detected for the first time!", results[0]);
          }
          this.latestHitResult = results[0];

          // Position and show the reticle on the detected surface
          if (this.reticle) {
            const refSpace = this.renderer.xr.getReferenceSpace();
            if (refSpace) {
              const pose = results[0].getPose(refSpace);
              if (pose) {
                this.reticle.visible = true;
                this.reticle.matrix.fromArray(pose.transform.matrix);
                this.reticle.matrix.decompose(
                  this.reticle.position,
                  this.reticle.quaternion,
                  this.reticle.scale
                );
              }
            }
          }
        } else {
          this.latestHitResult = null;
          if (this.reticle) this.reticle.visible = false;
        }
      }

      this.renderer.render(this.scene, this.camera);
    });

    // ── Clean up when the session ends ───────────────────────────────────────
    this.session.addEventListener("end", () => {
      this.hitTestSource?.cancel();
      this.hitTestSource = null;
      this.latestHitResult = null;

      this.renderer.setAnimationLoop(null);
      this.renderer.domElement.remove();

      this.session = null;

      console.log("❌ AR Ended");
    });
  }

  // ── Handle a select (tap) event ─────────────────────────────────────────────
  // eventFrame: the XRFrame passed from the select event (may be null if called directly)
  private handleSelect(eventFrame?: XRFrame): void {
    // DIAGNOSTIC: always log currentLabel when a tap arrives
    console.log(`👆 [DIAG] handleSelect() — currentLabel: "${this.currentLabel}", latestHitResult:`, this.latestHitResult);

    if (!this.currentLabel) {
      console.warn("⚠️  [DIAG] Tap ignored – currentLabel is empty.",
        "setCurrentLabel() may not have been called from React.");
      return;
    }

    const refSpace = this.renderer.xr.getReferenceSpace();
    console.log("🔍 [DIAG] Reference space:", refSpace);

    // ── Strategy 1: use the hit result we have (from event.frame or last frame)
    if (this.latestHitResult && refSpace) {
      const pose = this.latestHitResult.getPose(refSpace);
      console.log("🔍 [DIAG] Pose from latestHitResult:", pose);

      if (pose) {
        const { x, y, z } = pose.transform.position;
        console.log(`📍 [DIAG] Hit pose: x=${x.toFixed(3)}, y=${y.toFixed(3)}, z=${z.toFixed(3)}`);
        this.placeMarker(new THREE.Vector3(x, y, z), this.currentLabel);
        return;
      }
    }

    // ── Strategy 2: try querying the eventFrame directly (belt-and-suspenders)
    if (eventFrame && this.hitTestSource && refSpace) {
      console.log("🔍 [DIAG] Trying eventFrame fallback hit-test query");
      const results = eventFrame.getHitTestResults(this.hitTestSource);
      console.log(`🔍 [DIAG] eventFrame results: ${results.length}`);
      if (results.length > 0) {
        const pose = results[0].getPose(refSpace);
        if (pose) {
          const { x, y, z } = pose.transform.position;
          console.log(`📍 [DIAG] eventFrame pose: x=${x.toFixed(3)}, y=${y.toFixed(3)}, z=${z.toFixed(3)}`);
          this.placeMarker(new THREE.Vector3(x, y, z), this.currentLabel);
          return;
        }
      }
    }

    // ── Strategy 3: camera-relative fallback (1 m in front of the camera)
    // This replicates the original behaviour that "worked", so the label is
    // always placed even when ARCore hasn't detected a surface yet.
    console.warn("⚠️  [DIAG] No hit result — using camera-relative fallback (1 m ahead)");
    const camPos = new THREE.Vector3();
    const camDir = new THREE.Vector3();
    this.camera.getWorldPosition(camPos);
    this.camera.getWorldDirection(camDir);
    const fallbackPos = camPos.addScaledVector(camDir, 1.0);
    this.placeMarker(fallbackPos, this.currentLabel);
  }

  // ── Create a canvas-based label sprite ──────────────────────────────────────
  private createLabel(text: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;

    const ctx = canvas.getContext("2d")!;

    // Background
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Border
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, canvas.width, canvas.height);

    // Text
    ctx.fillStyle = "white";
    ctx.font = "bold 48px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
    });

    const sprite = new THREE.Sprite(material);

    sprite.scale.set(0.45, 0.12, 1);

    return sprite;
  }

  public placeMarker(position: THREE.Vector3, label: string) {
    if (!this.scene) {
      console.error("❌ [DIAG] placeMarker called but this.scene is null!");
      return;
    }

    if (this.marker) {
      this.scene.remove(this.marker);
    }

    // ── DIAGNOSTIC: place a solid red cube first to verify THREE scene
    // ── placement works independently of the sprite/canvas renderer.
    // ── If the red cube appears, the hit-pose pipeline is correct and
    // ── the bug is isolated to createLabel / SpriteMaterial.
    const debugGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const debugMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const debugCube = new THREE.Mesh(debugGeo, debugMat);
    debugCube.position.copy(position);
    this.scene.add(debugCube);
    console.log("🟥 [DIAG] Red debug cube added at", position);

    // ── Also add the label sprite on top of the cube ─────────────────────────
    const sprite = this.createLabel(label);
    // Offset the sprite slightly above the cube so both are visible
    sprite.position.copy(position);
    sprite.position.y += 0.08;

    this.marker = debugCube;
    this.scene.add(sprite);

    console.log(`✅ [DIAG] placeMarker complete — label "${label}" at`, position,
      "| scene children:", this.scene.children.length);
  }

  async captureFrame(): Promise<Blob | null> {
    console.log("📸 Capture requested");
    return null;
  }

  async endAR() {
    if (this.session) {
      await this.session.end();
    }
  }
}
