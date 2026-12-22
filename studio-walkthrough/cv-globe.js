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
  const {
    AmbientLight, DirectionalLight, Mesh, MeshPhongMaterial, OrthographicCamera, Scene,
    SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer,
  } = await import('./assets/vendor/three.module.min.js');

  const stage = atlas.querySelector('.globe-stage');
  const view = stage.querySelector('.globe-view');
  const canvas = view.querySelector('canvas');
  const pins = view.querySelector('.globe-pins');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

  let texture;
  try {
    texture = await new TextureLoader().loadAsync(new URL('./assets/cv-world-map.webp', import.meta.url).href);
  } catch {
    renderer.dispose();
    return;
  }
  texture.colorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 10);
  const direction = new Vector3();
  const screen = new Vector3();
  const radians = Math.PI / 180;
  const home = { lat: 18, lon: 39 };
  let { lat, lon } = home;
  let frame = 0;
  let animation = 0;
  let drag = null;

  scene.add(new Mesh(
    new SphereGeometry(1, 64, 40),
    new MeshPhongMaterial({ map: texture, shininess: 11, specular: 0x122427 }),
  ));
  scene.add(new AmbientLight(0xc5d7d5, 1.75));
  const keyLight = new DirectionalLight(0xffdfb2, 2.05);
  scene.add(keyLight);

  function coordinates(vector, latitude, longitude) {
    const phi = latitude * radians;
    const lambda = longitude * radians;
    return vector.set(Math.cos(phi) * Math.cos(lambda), Math.sin(phi), -Math.cos(phi) * Math.sin(lambda));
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
    return { city, line, button, vector: coordinates(new Vector3(), Number(city.dataset.lat), Number(city.dataset.lon)) };
  });

  function positionPins(width, height) {
    const visible = [];
    for (const marker of markers) {
      const front = marker.vector.dot(direction) > .23;
      marker.button.hidden = !front;
      marker.line.hidden = true;
      if (!front) continue;
      screen.copy(marker.vector).project(camera);
      const x = (screen.x + 1) * width / 2;
      const y = (1 - screen.y) * height / 2;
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
    const { clientWidth: width, clientHeight: height } = view;
    if (!width || !height) return;
    const radius = Math.max(1.12, 1.12 * height / width);
    camera.top = radius;
    camera.bottom = -radius;
    camera.left = -radius * width / height;
    camera.right = -camera.left;
    camera.updateProjectionMatrix();
    coordinates(direction, lat, lon);
    camera.position.copy(direction).multiplyScalar(3);
    camera.lookAt(0, 0, 0);
    keyLight.position.set(-2, 3, 4).applyQuaternion(camera.quaternion);
    renderer.render(scene, camera);
    positionPins(width, height);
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
    reveal(true);
    queueRender();
  });

  const observer = new ResizeObserver(() => {
    if (stage.hidden) return;
    renderer.setSize(view.clientWidth, view.clientHeight, false);
    queueRender();
  });
  observer.observe(view);
  reveal(true);
}

buildGlobe().catch(() => {
  // The city links and career timeline remain usable if the globe cannot render.
});
