// Three.js globe with validators + message arcs
// Exposes window.initGlobe(container, validators, opts) -> { setStyle, spawnArc, updateValidators, dispose }

(function () {
  const R = 1;
  const VALIDATOR_ALT = 1.005;

  const TIER_COLORS = {
    1: "#5ED7FF",
    2: "#B88CFF",
    3: "#FFC872",
  };
  window.TIER_COLORS = TIER_COLORS;

  const TIER_LABELS = {
    1: "Tier 1 \u00b7 Core",
    2: "Tier 2 \u00b7 Trusted",
    3: "Tier 3 \u00b7 Community",
  };
  window.TIER_LABELS = TIER_LABELS;

  function latLonToVec3(lat, lon, radius) {
    const phi = (90 - lat) * Math.PI / 180;
    const theta = (lon + 180) * Math.PI / 180;
    const x = -radius * Math.sin(phi) * Math.cos(theta);
    const z = radius * Math.sin(phi) * Math.sin(theta);
    const y = radius * Math.cos(phi);
    return new THREE.Vector3(x, y, z);
  }

  function makeArcCurve(start, end, arcHeight) {
    arcHeight = arcHeight || 0.35;
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const dist = start.distanceTo(end);
    mid.normalize().multiplyScalar(R + dist * arcHeight);
    return new THREE.QuadraticBezierCurve3(start, mid, end);
  }

  // Procedural radial glow texture
  function makeGlowTexture(color) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    const r = Math.floor(color.r * 255);
    const g = Math.floor(color.g * 255);
    const b = Math.floor(color.b * 255);
    grad.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",1)");
    grad.addColorStop(0.3, "rgba(" + r + "," + g + "," + b + ",0.6)");
    grad.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  window.initGlobe = function (container, validators, opts) {
    opts = opts || {};

    const scene = new THREE.Scene();
    const width = container.clientWidth;
    const height = container.clientHeight;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0, 3.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Globe group
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Inner dark sphere
    const coreGeo = new THREE.SphereGeometry(R * 0.995, 64, 64);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0x0a0f18 });
    const core = new THREE.Mesh(coreGeo, coreMat);
    globeGroup.add(core);

    // Atmospheric glow
    const glowGeo = new THREE.SphereGeometry(R * 1.12, 64, 64);
    const glowMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0x3a6fa8) } },
      vertexShader: [
        "varying vec3 vNormal;",
        "void main() {",
        "  vNormal = normalize(normalMatrix * normal);",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "varying vec3 vNormal;",
        "uniform vec3 uColor;",
        "void main() {",
        "  float intensity = pow(0.55 - dot(vNormal, vec3(0,0,1.0)), 2.0);",
        "  gl_FragColor = vec4(uColor, 1.0) * intensity;",
        "}"
      ].join("\n"),
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    scene.add(glow);

    // Dot matrix continents
    const dotGroup = new THREE.Group();
    globeGroup.add(dotGroup);

    const dotPositions = [];
    var LAND = window.LAND_DOTS || [];
    for (var i = 0; i < LAND.length; i += 2) {
      var v = latLonToVec3(LAND[i], LAND[i + 1], R * 1.001);
      dotPositions.push(v.x, v.y, v.z);
    }
    var dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(dotPositions, 3));
    var dotMat = new THREE.PointsMaterial({
      color: 0x6b8aa8,
      size: 0.009,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8,
    });
    var dots = new THREE.Points(dotGeo, dotMat);
    dotGroup.add(dots);

    // Wireframe style
    var wireGeo = new THREE.SphereGeometry(R * 1.0015, 36, 24);
    var wireMat = new THREE.MeshBasicMaterial({
      color: 0x2a4a6e,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    var wireMesh = new THREE.Mesh(wireGeo, wireMat);
    wireMesh.visible = false;
    globeGroup.add(wireMesh);

    // Lat/lon grid
    var gridMat = new THREE.LineBasicMaterial({ color: 0x1a2738, transparent: true, opacity: 0.6 });
    var gridGroup = new THREE.Group();
    for (var lat = -60; lat <= 60; lat += 30) {
      var points = [];
      for (var lon = -180; lon <= 180; lon += 4) {
        points.push(latLonToVec3(lat, lon, R * 1.0005));
      }
      gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMat));
    }
    for (var lon = -180; lon < 180; lon += 30) {
      var points = [];
      for (var lat = -90; lat <= 90; lat += 4) {
        points.push(latLonToVec3(lat, lon, R * 1.0005));
      }
      gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMat));
    }
    globeGroup.add(gridGroup);

    // Validator nodes
    var validatorGroup = new THREE.Group();
    globeGroup.add(validatorGroup);
    var validatorMeshes = [];

    function buildValidatorMeshes(vals) {
      // Clear existing
      while (validatorGroup.children.length) {
        var child = validatorGroup.children[0];
        validatorGroup.remove(child);
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (child.material.map) child.material.map.dispose();
          child.material.dispose();
        }
      }
      validatorMeshes = [];

      vals.forEach(function (v, i) {
        var pos = latLonToVec3(v.lat, v.lon, VALIDATOR_ALT);
        var color = new THREE.Color(TIER_COLORS[v.tier] || TIER_COLORS[3]);

        // Core point
        var cGeo = new THREE.SphereGeometry(0.008, 12, 12);
        var cMat = new THREE.MeshBasicMaterial({ color: color });
        var cMesh = new THREE.Mesh(cGeo, cMat);
        cMesh.position.copy(pos);
        validatorGroup.add(cMesh);

        // Glow sprite
        var spriteMat = new THREE.SpriteMaterial({
          map: makeGlowTexture(color),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        var sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(0.06, 0.06, 0.06);
        sprite.position.copy(pos);
        validatorGroup.add(sprite);

        // Invisible hit sphere
        var hitGeo = new THREE.SphereGeometry(0.03, 8, 8);
        var hitMat = new THREE.MeshBasicMaterial({ visible: false });
        var hit = new THREE.Mesh(hitGeo, hitMat);
        hit.position.copy(pos);
        hit.userData.validator = v;
        hit.userData.index = i;
        validatorGroup.add(hit);

        validatorMeshes.push({ core: cMesh, sprite: sprite, hit: hit, baseScale: 0.06, color: color, pulse: 0 });
      });
    }

    buildValidatorMeshes(validators);

    // Arc system
    var arcGroup = new THREE.Group();
    globeGroup.add(arcGroup);
    var activeArcs = [];

    function spawnArc(fromIdx, toIdx) {
      var a = validators[fromIdx];
      var b = validators[toIdx];
      if (!a || !b) return;
      var start = latLonToVec3(a.lat, a.lon, VALIDATOR_ALT);
      var end = latLonToVec3(b.lat, b.lon, VALIDATOR_ALT);
      var curve = makeArcCurve(start, end, 0.28);
      var segments = 48;
      var pts = curve.getPoints(segments);

      var geo = new THREE.BufferGeometry().setFromPoints(pts);
      var colors = new Float32Array(pts.length * 3);
      var baseColor = new THREE.Color(TIER_COLORS[a.tier] || TIER_COLORS[3]);
      for (var i = 0; i < pts.length; i++) {
        colors[i * 3] = baseColor.r;
        colors[i * 3 + 1] = baseColor.g;
        colors[i * 3 + 2] = baseColor.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

      var mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      var line = new THREE.Line(geo, mat);
      arcGroup.add(line);

      // Traveling pulse dot
      var pulseMat = new THREE.SpriteMaterial({
        map: makeGlowTexture(baseColor),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      var pulse = new THREE.Sprite(pulseMat);
      pulse.scale.set(0.05, 0.05, 0.05);
      arcGroup.add(pulse);

      activeArcs.push({
        line: line,
        pulse: pulse,
        curve: curve,
        points: pts,
        t: 0,
        life: 1.6 + Math.random() * 0.8,
        fromIdx: fromIdx,
        toIdx: toIdx,
        color: baseColor,
      });

      // Pulse source and dest
      if (validatorMeshes[fromIdx]) {
        validatorMeshes[fromIdx].pulse = Math.max(validatorMeshes[fromIdx].pulse, 0.6);
      }
      setTimeout(function () {
        if (validatorMeshes[toIdx]) {
          validatorMeshes[toIdx].pulse = Math.max(validatorMeshes[toIdx].pulse, 1.0);
        }
      }, 900);

      if (opts.onMessage) {
        opts.onMessage({ from: a, to: b, fromIdx: fromIdx, toIdx: toIdx });
      }
    }

    // Compute initial rotation to show the most validators
    // Find the longitude that maximizes visible nodes (within ±90° of center)
    function computeBestRotation(vals) {
      if (!vals || vals.length === 0) return { rotX: 0.15, rotY: 0.15 };
      var bestLon = 0, bestCount = 0;
      // Test every 10° of longitude
      for (var testLon = -180; testLon < 180; testLon += 10) {
        var count = 0;
        for (var i = 0; i < vals.length; i++) {
          var diff = vals[i].lon - testLon;
          // Wrap to [-180, 180]
          while (diff > 180) diff -= 360;
          while (diff < -180) diff += 360;
          if (Math.abs(diff) <= 90) count++;
        }
        if (count > bestCount) {
          bestCount = count;
          bestLon = testLon;
        }
      }
      // Convert longitude to globe Y rotation
      // At rotY=0, camera faces lon=-90 (Pacific). Offset by -π/2 to correct.
      var rotY = -Math.PI / 2 - bestLon * Math.PI / 180;
      // Slight tilt to show both hemispheres
      var avgLat = 0;
      var n = 0;
      for (var i = 0; i < vals.length; i++) {
        var diff = vals[i].lon - bestLon;
        while (diff > 180) diff -= 360;
        while (diff < -180) diff += 360;
        if (Math.abs(diff) <= 90) {
          avgLat += vals[i].lat;
          n++;
        }
      }
      avgLat = n > 0 ? avgLat / n : 20;
      // Clamp tilt so we don't look at a pole
      var rotX = Math.max(-0.4, Math.min(0.4, avgLat * Math.PI / 180 * 0.5));
      return { rotX: rotX, rotY: rotY };
    }

    var bestRot = computeBestRotation(validators);
    var rotX = bestRot.rotX, rotY = bestRot.rotY;
    var targetRotX = rotX, targetRotY = rotY;
    var dragging = false;
    var lastX = 0, lastY = 0;

    var dom = renderer.domElement;
    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", function (e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = "grabbing";
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener("pointermove", function (e) {
      if (dragging) {
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        targetRotY += dx * 0.005;
        targetRotX += dy * 0.005;
        targetRotX = Math.max(-Math.PI / 2 + 0.2, Math.min(Math.PI / 2 - 0.2, targetRotX));
      }
      handleHover(e);
    });
    dom.addEventListener("pointerup", function () {
      dragging = false;
      dom.style.cursor = "grab";
    });
    dom.addEventListener("pointerleave", function () {
      dragging = false;
      if (opts.onHover) opts.onHover(null);
    });

    // Raycaster hover
    var raycaster = new THREE.Raycaster();
    var mouse = new THREE.Vector2();
    var hoveredIdx = -1;

    function handleHover(e) {
      var rect = dom.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      var hits = validatorMeshes.map(function (m) { return m.hit; });
      var intersects = raycaster.intersectObjects(hits, false);
      var newIdx = -1;
      if (intersects.length > 0) {
        newIdx = intersects[0].object.userData.index;
      }
      if (newIdx !== hoveredIdx) {
        hoveredIdx = newIdx;
        if (opts.onHover) {
          if (hoveredIdx >= 0) {
            opts.onHover({
              validator: validators[hoveredIdx],
              screenX: e.clientX - rect.left,
              screenY: e.clientY - rect.top,
            });
          } else {
            opts.onHover(null);
          }
        }
      }
    }

    // Animate
    var clock = new THREE.Clock();
    var running = true;

    function tick() {
      if (!running) return;
      var dt = clock.getDelta();

      if (!dragging) {
        targetRotY += dt * 0.05;
      }
      rotX += (targetRotX - rotX) * 0.08;
      rotY += (targetRotY - rotY) * 0.08;
      globeGroup.rotation.x = rotX;
      globeGroup.rotation.y = rotY;

      // Validator pulses
      validatorMeshes.forEach(function (m) {
        if (m.pulse > 0) {
          m.pulse = Math.max(0, m.pulse - dt * 1.5);
          var s = m.baseScale * (1 + m.pulse * 2.5);
          m.sprite.scale.set(s, s, s);
          m.sprite.material.opacity = 1;
        } else {
          var s = m.baseScale;
          m.sprite.scale.set(s, s, s);
          m.sprite.material.opacity = 0.85;
        }
      });

      // Animate arcs
      for (var i = activeArcs.length - 1; i >= 0; i--) {
        var a = activeArcs[i];
        a.t += dt / a.life;
        if (a.t >= 1.2) {
          arcGroup.remove(a.line);
          arcGroup.remove(a.pulse);
          a.line.geometry.dispose();
          a.line.material.dispose();
          activeArcs.splice(i, 1);
          continue;
        }
        var drawT = Math.min(1, a.t);
        var fadeOut = a.t > 1 ? 1 - (a.t - 1) / 0.2 : 1;
        a.line.material.opacity = 0.5 * fadeOut;
        var segments = a.points.length;
        var shown = Math.floor(drawT * segments);
        a.line.geometry.setDrawRange(0, Math.max(2, shown));

        if (a.t <= 1) {
          var pos = a.curve.getPoint(a.t);
          a.pulse.position.copy(pos);
          a.pulse.material.opacity = 1;
        } else {
          a.pulse.material.opacity = 0;
        }
      }

      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    }
    tick();

    // Resize
    function onResize() {
      var w = container.clientWidth;
      var h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", onResize);

    // Style switcher
    function setStyle(style) {
      if (style === "dots") {
        dots.visible = true;
        dotMat.color.setHex(0x6b8aa8);
        dotMat.size = 0.009;
        dotMat.opacity = 0.8;
        wireMesh.visible = false;
        gridGroup.visible = true;
        coreMat.color.setHex(0x0a0f18);
      } else if (style === "wireframe") {
        dots.visible = true;
        dotMat.color.setHex(0x9ee0ff);
        dotMat.size = 0.008;
        dotMat.opacity = 0.95;
        wireMesh.visible = true;
        gridGroup.visible = false;
        coreMat.color.setHex(0x060a12);
      } else if (style === "topographic") {
        dots.visible = true;
        dotMat.color.setHex(0x8fb3d9);
        dotMat.size = 0.012;
        dotMat.opacity = 1.0;
        wireMesh.visible = false;
        gridGroup.visible = true;
        coreMat.color.setHex(0x0c1220);
      }
    }

    // Update validators (for live refresh)
    function updateValidators(newValidators) {
      validators = newValidators;
      buildValidatorMeshes(validators);
    }

    return {
      setStyle: setStyle,
      spawnArc: spawnArc,
      updateValidators: updateValidators,
      get validators() { return validators; },
      get validatorMeshes() { return validatorMeshes; },
      dispose: function () {
        running = false;
        window.removeEventListener("resize", onResize);
        renderer.dispose();
        container.removeChild(renderer.domElement);
      },
    };
  };
})();
