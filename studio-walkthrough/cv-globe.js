const atlas = document.querySelector('.cv-atlas');
const dialog = document.querySelector('.cv-city-dialog');
const details = dialog.querySelector('.cv-city-details');
const cities = [...atlas.querySelectorAll('.globe-cities a')];
let pointGlobeAt;

if (window.parent !== window && new URLSearchParams(location.search).get('view') === 'globe') {
  document.documentElement.classList.add('cv-embedded');
  const credit = atlas.querySelector('.globe-credit');
  credit.target = '_blank';
  credit.rel = 'noopener';
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !dialog.open) {
      window.parent.postMessage('close-studio-globe', location.origin);
    }
  });
}

function openCity(city) {
  if (typeof dialog.showModal !== 'function') return false;

  document.querySelector('#cv-city-name').textContent = city.querySelector('strong').textContent;
  document.querySelector('#cv-city-country').textContent = city.querySelector('span').textContent;
  details.replaceChildren();
  for (const id of city.dataset.entries.split(' ')) {
    const entry = document.getElementById(id);
    const section = document.createElement('section');
    if (entry.matches('article')) {
      section.append(...[...entry.children].map(child => {
        const copy = child.cloneNode(true);
        copy.removeAttribute('id');
        return copy;
      }));
    } else {
      const title = document.createElement('h3');
      title.textContent = entry.textContent;
      section.append(title, ...[...entry.parentElement.querySelectorAll('p')].map(p => p.cloneNode(true)));
    }
    details.append(section);
  }

  dialog.showModal();
  dialog.scrollTop = 0;
  cities.forEach(link => {
    if (link === city) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  pointGlobeAt?.(city);
  return true;
}

cities.forEach(city => {
  if (typeof dialog.showModal === 'function') city.setAttribute('aria-haspopup', 'dialog');
  city.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (openCity(city)) event.preventDefault();
  });
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

async function buildGlobe() {
  const stage = atlas.querySelector('.globe-stage');
  const view = stage.querySelector('.globe-view');
  const canvas = view.querySelector('canvas');
  const pins = view.querySelector('.globe-pins');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const map = new Image();
  map.src = new URL(compact ? './assets/cv-world-map-compact.webp' : './assets/cv-world-map.webp', import.meta.url).href;
  await map.decode();

  let drawMap = createGlobeRenderer(canvas, map);
  let width = 0;
  let height = 0;
  const radians = Math.PI / 180;
  const home = { lat: 18, lon: 39 };
  let { lat, lon } = home;
  let frame = 0;
  let animation = 0;
  let drag = null;

  function coordinates(latitude, longitude) {
    const phi = latitude * radians;
    const lambda = longitude * radians;
    return [Math.cos(phi) * Math.cos(lambda), Math.sin(phi), -Math.cos(phi) * Math.sin(lambda)];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  const markers = cities.map(city => {
    const line = document.createElement('span');
    line.className = 'globe-leader';
    line.setAttribute('aria-hidden', 'true');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'globe-pin';
    button.title = city.querySelector('strong').textContent;
    button.setAttribute('aria-label', `Open ${button.title} details`);
    button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', () => openCity(city));
    pins.append(line, button);
    return { city, line, button, vector: coordinates(Number(city.dataset.lat), Number(city.dataset.lon)) };
  });

  function positionPins(direction, right, up, pixelRadius) {
    const visible = [];
    for (const marker of markers) {
      const front = dot(marker.vector, direction) > .23;
      marker.button.hidden = !front;
      marker.line.hidden = true;
      if (!front) continue;
      const x = width / 2 + dot(marker.vector, right) * pixelRadius;
      const y = height / 2 - dot(marker.vector, up) * pixelRadius;
      visible.push({ marker, x, y, labelY: y });
    }

    // Give geographically close pins separate touch targets while retaining their map anchors.
    visible.sort((a, b) => a.y - b.y || a.x - b.x);
    const spacing = 44;
    for (let i = 0; i < visible.length; i++) {
      const first = visible[i];
      for (const second of visible.slice(i + 1)) {
        const horizontal = Math.abs(first.x - second.x);
        if (horizontal >= spacing) continue;
        const vertical = Math.sqrt(spacing ** 2 - horizontal ** 2);
        if (second.labelY - first.labelY >= vertical) continue;
        const offset = (vertical - second.labelY + first.labelY) / 2;
        first.labelY -= offset;
        second.labelY += offset;
      }
    }
    // After a cluster spreads, keep each subsequent hit target clear of the preceding targets.
    for (let i = 0; i < visible.length; i++) {
      const point = visible[i];
      for (const earlier of visible.slice(0, i)) {
        const horizontal = Math.abs(earlier.x - point.x);
        if (horizontal < spacing) point.labelY = Math.max(point.labelY, earlier.labelY + Math.sqrt(spacing ** 2 - horizontal ** 2));
      }
    }

    for (const { marker, x, y, labelY } of visible) {
      const pinY = Math.max(22, Math.min(height - 22, labelY));
      marker.button.style.transform = `translate(${x - 22}px, ${pinY - 22}px)`;
      const distance = Math.abs(pinY - y);
      if (distance > 3) {
        marker.line.hidden = false;
        marker.line.style.width = `${distance}px`;
        marker.line.style.transform = `translate(${x}px, ${y}px) rotate(${pinY > y ? 90 : -90}deg)`;
      }
    }
  }

  function render() {
    frame = 0;
    if (stage.hidden || !width || !height) return;
    const radius = Math.max(1.12, 1.12 * height / width);
    const phi = lat * radians;
    const lambda = lon * radians;
    const direction = coordinates(lat, lon);
    const right = [-Math.sin(lambda), 0, -Math.cos(lambda)];
    const up = [-Math.sin(phi) * Math.cos(lambda), Math.cos(phi), Math.sin(phi) * Math.sin(lambda)];
    drawMap(direction, right, up, radius * width / height, radius);
    positionPins(direction, right, up, height / (2 * radius));
  }

  function queueRender() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function turnTo(nextLat, nextLon) {
    cancelAnimationFrame(animation);
    const startLat = lat;
    const startLon = lon;
    const delta = ((nextLon - startLon + 180) % 360 + 360) % 360 - 180;
    const start = performance.now();
    const duration = motion.matches ? 0 : 430;
    function step(now) {
      const progress = duration ? Math.min(Math.max((now - start) / duration, 0), 1) : 1;
      const eased = 1 - (1 - progress) ** 3;
      lat = startLat + (nextLat - startLat) * eased;
      lon = startLon + delta * eased;
      queueRender();
      if (progress < 1) animation = requestAnimationFrame(step);
    }
    animation = requestAnimationFrame(step);
  }

  function constrainLatitude(value) { return Math.max(-78, Math.min(78, value)); }

  pointGlobeAt = city => {
    markers.forEach(marker => {
      if (marker.city === city) marker.button.setAttribute('aria-current', 'location');
      else marker.button.removeAttribute('aria-current');
    });
    turnTo(Number(city.dataset.lat), Number(city.dataset.lon));
  };

  view.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelAnimationFrame(animation);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false };
  });
  view.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    if (!drag.moving) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
      drag.moving = true;
      view.setPointerCapture(event.pointerId);
      view.classList.add('is-dragging');
    }
    const degreesPerPixel = 145 / Math.min(view.clientWidth, view.clientHeight);
    lon -= (event.clientX - drag.x) * degreesPerPixel;
    lat = constrainLatitude(lat + (event.clientY - drag.y) * degreesPerPixel);
    drag.x = event.clientX;
    drag.y = event.clientY;
    queueRender();
  });
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    view.classList.remove('is-dragging');
  }
  view.addEventListener('pointerup', finishDrag);
  view.addEventListener('pointercancel', finishDrag);
  view.addEventListener('pointerleave', event => {
    if (!drag?.moving) finishDrag(event);
  });

  view.addEventListener('keydown', event => {
    if (event.target !== view) return;
    const turns = { ArrowLeft: [0, 18], ArrowRight: [0, -18], ArrowUp: [-14, 0], ArrowDown: [14, 0] };
    if (!Object.hasOwn(turns, event.key)) return;
    event.preventDefault();
    cancelAnimationFrame(animation);
    const [latitude, longitude] = turns[event.key];
    lat = constrainLatitude(lat + latitude);
    lon += longitude;
    queueRender();
  });

  stage.querySelectorAll('[data-turn]').forEach(button => {
    button.addEventListener('click', () => {
      const turn = Number(button.dataset.turn);
      if (turn) turnTo(lat, lon - 32 * turn);
      else turnTo(home.lat, home.lon);
    });
  });

  function reveal(ready) {
    stage.hidden = !ready;
    atlas.querySelector('.globe-instructions').hidden = !ready;
    atlas.querySelector('.globe-fallback').hidden = ready;
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    reveal(false);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      drawMap = createGlobeRenderer(canvas, map);
      reveal(true);
      queueRender();
    } catch {
      reveal(false);
    }
  });

  const observer = new ResizeObserver(() => {
    if (stage.hidden) return;
    width = view.clientWidth;
    height = view.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, compact ? 1.35 : 1.75);
    const nextWidth = Math.round(width * scale);
    const nextHeight = Math.round(height * scale);
    if (canvas.width !== nextWidth) canvas.width = nextWidth;
    if (canvas.height !== nextHeight) canvas.height = nextHeight;
    queueRender();
  });
  observer.observe(view);
  reveal(true);
  const selected = cities.find(city => city.hasAttribute('aria-current'));
  if (selected) pointGlobeAt(selected);
}

function createGlobeRenderer(canvas, image) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: false });
  if (!gl) throw new Error('WebGL unavailable');

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  // Orthographic projection of the map. The same view axes also position the HTML pins.
  const vertex = compile(gl.VERTEX_SHADER, `
    attribute vec2 corner;
    varying vec2 plane;
    uniform vec2 extent;
    void main() {
      gl_Position = vec4(corner, 0.0, 1.0);
      plane = corner * extent;
    }
  `);
  const fragment = compile(gl.FRAGMENT_SHADER, `
    precision highp float;
    varying vec2 plane;
    uniform vec3 forward;
    uniform vec3 right;
    uniform vec3 up;
    uniform sampler2D worldMap;
    uniform float edge;
    const float PI = 3.14159265;
    void main() {
      float distanceSquared = dot(plane, plane);
      if (distanceSquared >= 1.0) discard;
      vec3 surface = vec3(plane, sqrt(1.0 - distanceSquared));
      vec3 normal = surface.x * right + surface.y * up + surface.z * forward;
      float longitude = atan(-normal.z, normal.x);
      float latitude = acos(clamp(normal.y, -1.0, 1.0));
      vec3 color = texture2D(worldMap, vec2(longitude / (2.0 * PI) + 0.5, latitude / PI)).rgb;
      float light = 0.72 + 0.46 * max(0.0, dot(surface, normalize(vec3(-2.0, 3.0, 4.0))));
      gl_FragColor = vec4(color * light, 1.0 - smoothstep(1.0 - edge, 1.0, distanceSquared));
    }
  `);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(corner);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const extent = gl.getUniformLocation(program, 'extent');
  const forward = gl.getUniformLocation(program, 'forward');
  const rightAxis = gl.getUniformLocation(program, 'right');
  const upAxis = gl.getUniformLocation(program, 'up');
  const edge = gl.getUniformLocation(program, 'edge');

  return (direction, right, up, horizontal, vertical) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(extent, horizontal, vertical);
    gl.uniform3fv(forward, direction);
    gl.uniform3fv(rightAxis, right);
    gl.uniform3fv(upAxis, up);
    gl.uniform1f(edge, 4 * vertical / canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

buildGlobe().catch(() => {
  // The city links and career timeline remain usable if the globe cannot render.
});
