const root = document.documentElement;
const progressBar = document.querySelector('.progress');
const dialog = document.querySelector('#case-dialog');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let activeCamera;
let cameraRequest = 0;
let opener;
let caseScrollPosition = 0;

document.addEventListener('click', (event) => {
  const link = event.target.closest('.case-link');
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const panel = document.querySelector(link.hash);
  if (!panel || typeof dialog.showModal !== 'function') return;

  event.preventDefault();
  opener = link;
  caseScrollPosition = window.scrollY;
  dialog.replaceChildren(...Array.from(panel.childNodes, (node) => node.cloneNode(true)));
  const title = dialog.querySelector('h2');
  title.id = 'active-case-title';
  dialog.setAttribute('aria-labelledby', title.id);
  dialog.showModal();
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

dialog.addEventListener('close', () => {
  opener?.focus({ preventScroll: true });
  window.scrollTo({ top: caseScrollPosition, behavior: 'instant' });
});

function updateProgress() {
  const maxScroll = root.scrollHeight - root.clientHeight;
  progressBar.style.setProperty('--progress', maxScroll > 0 ? scrollY / maxScroll : 0);
}

addEventListener('scroll', updateProgress, { passive: true });
addEventListener('resize', updateProgress);
updateProgress();

async function configureCamera() {
  const request = ++cameraRequest;
  activeCamera?.dispose();
  activeCamera = undefined;

  if (reducedMotion.matches) return;

  try {
    const { createStudioCamera } = await import('./studio-camera.js');
    if (request !== cameraRequest) return;
    activeCamera = createStudioCamera(document.querySelector('#studio'), document.querySelectorAll('.chapter'));
  } catch (error) {
    // The HTML walkthrough and case studies remain available without WebGL.
    console.info('The studio is using the still-scene view.', error.message);
  }
}

reducedMotion.addEventListener('change', configureCamera);
configureCamera();
