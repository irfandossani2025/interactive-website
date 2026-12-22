const rail = document.querySelector('.cv-rail');
const tabs = Array.from(rail.querySelectorAll('a'));
const panels = tabs.map(tab => document.getElementById(tab.hash.slice(1)));
const controls = document.querySelector('.cv-controls');
const position = controls.querySelector('.cv-position');
const previous = controls.querySelector('[data-step="-1"]');
const next = controls.querySelector('[data-step="1"]');
const mobile = window.matchMedia('(max-width: 760px)');
let activeIndex = 0;

function showRole(index, { updateAddress = false, focusTab = false } = {}) {
  tabs.forEach((tab, tabIndex) => {
    const active = tabIndex === index;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panels[tabIndex].hidden = !active;
  });

  activeIndex = index;
  const tab = tabs[index];
  const name = tab.lastChild.textContent.trim();
  position.textContent = `${index + 1} of ${tabs.length} · ${name}`;
  previous.setAttribute('aria-disabled', String(index === 0));
  next.setAttribute('aria-disabled', String(index === tabs.length - 1));

  if (updateAddress) history.replaceState(history.state, '', tab.hash);
  if (focusTab) tab.focus({ preventScroll: true });

  if (mobile.matches) {
    const tabBounds = tab.getBoundingClientRect();
    const railBounds = rail.getBoundingClientRect();
    if (tabBounds.left < railBounds.left || tabBounds.right > railBounds.right) {
      rail.scrollLeft += tabBounds.left - railBounds.left;
    }
  }
}

function showLinkedRole() {
  const index = tabs.findIndex(tab => tab.hash === location.hash);
  if (index !== -1) showRole(index);
}

function updateOrientation() {
  rail.setAttribute('aria-orientation', mobile.matches ? 'horizontal' : 'vertical');
}

rail.setAttribute('role', 'tablist');
tabs.forEach((tab, index) => {
  const panel = panels[index];
  tab.id = `tab-${panel.id}`;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', panel.id);
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  panel.tabIndex = 0;

  tab.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showRole(index, { updateAddress: true });
  });

  tab.addEventListener('keydown', event => {
    const moves = {
      Home: 0,
      End: tabs.length - 1,
      [mobile.matches ? 'ArrowRight' : 'ArrowDown']: (index + 1) % tabs.length,
      [mobile.matches ? 'ArrowLeft' : 'ArrowUp']: (index - 1 + tabs.length) % tabs.length,
    };
    if (event.key === ' ') {
      event.preventDefault();
      showRole(index, { updateAddress: true });
    } else if (Object.hasOwn(moves, event.key)) {
      event.preventDefault();
      showRole(moves[event.key], { updateAddress: true, focusTab: true });
    }
  });
});

controls.addEventListener('click', event => {
  const button = event.target.closest('[data-step]');
  if (!button || button.getAttribute('aria-disabled') === 'true') return;
  showRole(activeIndex + Number(button.dataset.step), { updateAddress: true });
});

mobile.addEventListener('change', updateOrientation);
window.addEventListener('hashchange', showLinkedRole);
updateOrientation();
showRole(0);
showLinkedRole();
controls.hidden = false;
