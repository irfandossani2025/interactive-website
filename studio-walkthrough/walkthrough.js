const root = document.documentElement;
const progressBar = document.querySelector('.progress');
const dialog = document.querySelector('#case-dialog');
const careerStop = document.querySelector('.career');
const globeLink = careerStop.querySelector('.globe-link');
const shopStop = document.querySelector('.swipewire');
const shopLink = shopStop.querySelector('.button');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let activeCamera;
let cameraRequest = 0;
let opener;
let caseScrollPosition = 0;
let maxScroll = 0;
let exhibitPress;
const tapTolerance = 9;
const exhibits = new Map([
  [careerStop, { link: globeLink, hit: (camera, x, y) => camera.hitsCareerGlobe(x, y) }],
  [shopStop, { link: shopLink, hit: (camera, x, y) => camera.hitsShopDisplay(x, y) }],
]);

function pointedExhibit(event) {
  const exhibit = exhibits.get(event.target);
  return activeCamera && exhibit?.hit(activeCamera, event.clientX, event.clientY) ? exhibit : undefined;
}

function staysWithinTap(event) {
  return exhibitPress && Math.hypot(event.clientX - exhibitPress.x, event.clientY - exhibitPress.y) <= tapTolerance;
}

function clearExhibitPointer() {
  exhibitPress = undefined;
  for (const stop of exhibits.keys()) stop.classList.remove('is-exhibit-pointed');
}

for (const stop of exhibits.keys()) {
  stop.addEventListener('pointerdown', (event) => {
    exhibitPress = undefined;
    if (!event.isPrimary || event.button !== 0) return;
    const exhibit = pointedExhibit(event);
    if (exhibit) exhibitPress = { exhibit, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  });
  stop.addEventListener('pointermove', (event) => {
    if (exhibitPress?.pointerId === event.pointerId && !staysWithinTap(event)) exhibitPress = undefined;
    if (event.pointerType === 'mouse') stop.classList.toggle('is-exhibit-pointed', Boolean(pointedExhibit(event)));
  });
  stop.addEventListener('pointercancel', clearExhibitPointer);
  stop.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') clearExhibitPointer();
  });
}
addEventListener('scroll', clearExhibitPointer, { passive: true });

document.addEventListener('click', (event) => {
  const exhibit = event.detail > 0 && staysWithinTap(event) && pointedExhibit(event);
  const tappedLink = exhibit && exhibitPress?.exhibit === exhibit ? exhibit.link : undefined;
  clearExhibitPointer();
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (tappedLink === shopLink) {
    location.assign(shopLink.href);
    return;
  }
  const tappedGlobe = tappedLink === globeLink;
  const link = tappedLink || event.target.closest('.case-link, .globe-link');
  if (!link) return;
  if (tappedGlobe && typeof dialog.showModal !== 'function') {
    location.assign(globeLink.href);
    return;
  }
  const isGlobe = link.classList.contains('globe-link');
  const panel = isGlobe ? document.querySelector('#studio-globe-panel').content : document.querySelector(link.hash);
  if (!panel || typeof dialog.showModal !== 'function') return;

  event.preventDefault();
  opener = link;
  caseScrollPosition = window.scrollY;
  dialog.classList.toggle('globe-dialog', isGlobe);
  dialog.replaceChildren(...Array.from(panel.childNodes, (node) => node.cloneNode(true)));
  const title = dialog.querySelector('h2');
  title.id = 'active-case-title';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.showModal();
  activeCamera?.setPaused(true);
  const frame = dialog.querySelector('iframe');
  if (frame) frame.src = frame.dataset.src;
});

dialog.addEventListener('click', (event) => {
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    return;
  }

  if (event.target.closest('.close')) {
    event.preventDefault();
    dialog.close();
  }
});

window.addEventListener('message', (event) => {
  const frame = dialog.querySelector('iframe');
  if (dialog.open && frame && event.origin === location.origin &&
      event.source === frame.contentWindow && event.data === 'close-studio-globe') dialog.close();
});

dialog.addEventListener('close', () => {
  dialog.querySelector('iframe')?.remove();
  opener?.focus({ preventScroll: true });
  window.scrollTo({ top: caseScrollPosition, behavior: 'instant' });
  activeCamera?.setPaused(false);
});

function updateProgress() {
  progressBar.style.setProperty('--progress', maxScroll > 0 ? scrollY / maxScroll : 0);
}

function updateProgressRange() {
  maxScroll = root.scrollHeight - root.clientHeight;
  updateProgress();
}

addEventListener('scroll', updateProgress, { passive: true });
addEventListener('resize', updateProgressRange);
const progressLayout = new ResizeObserver(updateProgressRange);
progressLayout.observe(document.querySelector('#walkthrough'));
updateProgressRange();

async function configureCamera() {
  const request = ++cameraRequest;
  activeCamera?.dispose();
  activeCamera = undefined;

  if (reducedMotion.matches) return;

  try {
    const { createStudioCamera } = await import('./studio-camera.js');
    if (request !== cameraRequest) return;
    activeCamera = createStudioCamera(document.querySelector('#studio'), document.querySelectorAll('.chapter'));
    if (dialog.open) activeCamera.setPaused(true);
  } catch (error) {
    // The HTML walkthrough and case studies remain available without WebGL.
    console.info('The studio is using the still-scene view.', error.message);
  }
}

reducedMotion.addEventListener('change', configureCamera);
configureCamera();
