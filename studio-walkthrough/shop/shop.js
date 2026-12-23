const categories = [
  '3D print kits',
  'E-cards & invitations',
  'Weddings & celebrations',
  'Planners & trackers',
  'Business & career',
  'Kids & classroom',
  'Wallpapers, stickers & art',
];

const pageSize = 12;
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const filters = document.querySelector('#filters');
const search = document.querySelector('#search');
const results = document.querySelector('#results');
const grid = document.querySelector('#products');
const template = document.querySelector('#product-template');
const showMore = document.querySelector('#show-more');
const clearFilters = document.querySelector('#clear-filters');
const details = document.querySelector('#product-details');
const detailLink = document.querySelector('#detail-link');
const featureButton = document.querySelector('.feature-cover');

let catalog = [];
let matches = [];
let visibleCount = 0;
let selectedFilter = 'All products';
let previewTrigger;

const priceLabel = ({ price }) => price === 0 ? 'Free' : usd.format(price);
const purchaseLabel = ({ price }) => price === 0 ? 'Get on Payhip' : 'Buy on Payhip';
const productURL = ({ id }) => `https://payhip.com/b/${id}`;

function setCover(image, product) {
  image.width = product.width;
  image.height = product.height;
  image.src = `covers/${product.id}.webp`;
}

function openDetails(product, trigger) {
  previewTrigger = trigger;
  setCover(document.querySelector('#detail-image'), product);
  document.querySelector('#detail-category').textContent = product.category;
  document.querySelector('#detail-title').textContent = product.title;
  document.querySelector('#detail-price').textContent = priceLabel(product);
  detailLink.href = productURL(product);
  detailLink.firstElementChild.textContent = purchaseLabel(product);
  details.showModal();
  details.scrollTop = 0;
}

function addProduct(product) {
  const card = template.content.firstElementChild.cloneNode(true);
  const cover = card.querySelector('button');
  const link = card.querySelector('a');
  const [heading] = product.title.split(/ \| | – | - /);
  const title = heading.length > 22 ? heading : product.title;
  setCover(cover.querySelector('img'), product);
  cover.setAttribute('aria-label', `Quick view: ${product.title}`);
  cover.addEventListener('click', () => openDetails(product, cover));
  card.querySelector('.product-category').textContent = product.category;
  card.querySelector('h3').textContent = title;
  card.querySelector('.price').textContent = priceLabel(product);
  link.href = productURL(product);
  link.firstElementChild.textContent = purchaseLabel(product);
  link.setAttribute('aria-label', `${purchaseLabel(product)}: ${product.title} (opens in a new tab)`);
  grid.append(card);
}

function renderNextPage() {
  matches.slice(visibleCount, visibleCount + pageSize).forEach(addProduct);
  visibleCount = grid.childElementCount;
  showMore.hidden = visibleCount >= matches.length;
  results.textContent = matches.length === 0 ? 'No products match. Try another search or category.' :
    `${matches.length} ${matches.length === 1 ? 'product' : 'products'}${visibleCount < matches.length ? ` · Showing ${visibleCount}` : ''}`;
}

function updateProducts() {
  const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  matches = catalog.filter(product => {
    if (selectedFilter === 'Free downloads' && product.price !== 0) return false;
    if (categories.includes(selectedFilter) && product.category !== selectedFilter) return false;
    const words = `${product.title} ${product.category}`.toLowerCase();
    return terms.every(term => words.includes(term));
  });

  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.textContent === selectedFilter));
  }
  clearFilters.hidden = selectedFilter === 'All products' && !search.value;
  grid.replaceChildren();
  visibleCount = 0;
  renderNextPage();
}

function setupFeatured() {
  const products = ['S1Pdl', 'fT4kz', '1SxYC'].map(id => catalog.find(product => product.id === id));
  let featured = 0;

  function renderFeature() {
    const product = products[featured];
    const title = product.title.split(' | ')[0];
    setCover(document.querySelector('#feature-image'), product);
    document.querySelector('#feature-title').textContent = title;
    featureButton.setAttribute('aria-label', `Quick view: ${product.title}`);
  }

  document.querySelector('#feature-prev').addEventListener('click', () => {
    featured = (featured + products.length - 1) % products.length;
    renderFeature();
  });
  document.querySelector('#feature-next').addEventListener('click', () => {
    featured = (featured + 1) % products.length;
    renderFeature();
  });
  featureButton.addEventListener('click', () => openDetails(products[featured], featureButton));
  renderFeature();
  document.querySelector('#feature').hidden = false;
}

details.addEventListener('close', () => previewTrigger?.focus());
details.addEventListener('click', event => {
  if (event.target === details) details.close();
});
search.addEventListener('input', updateProducts);
clearFilters.addEventListener('click', () => {
  search.value = '';
  selectedFilter = 'All products';
  updateProducts();
  filters.firstElementChild.focus();
});
showMore.addEventListener('click', () => {
  const firstNewCard = visibleCount;
  renderNextPage();
  grid.children[firstNewCard]?.querySelector('button').focus();
});

async function startShop() {
  const response = await fetch('catalog.json');
  if (!response.ok) throw new Error('Product catalog could not be loaded.');
  catalog = await response.json();
  for (const name of ['All products', ...categories, 'Free downloads']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => {
      selectedFilter = name;
      updateProducts();
    });
    filters.append(button);
  }
  setupFeatured();
  updateProducts();
  document.querySelector('#catalog-message').hidden = true;
  document.querySelector('#search-box').hidden = false;
  document.querySelector('#results-bar').hidden = false;
  filters.hidden = false;
}

startShop().catch(error => console.error(error));
