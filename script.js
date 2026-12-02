'use strict';

(() => {
  /* Store settings --------------------------------------------------------
     Keep the WhatsApp number in international format: 2567XXXXXXXX.
     Instagram and Web3Forms are optional; their links/features stay off
     until a real URL or access key has been added here.
  */
  const CONFIG = Object.freeze({
    whatsappNumber: '256755951244',
    instagramUrl: '',
    web3formsAccessKey: '',
    pickupAddress: 'Shop A05, First Floor, King Fahad Plaza, Wilson Road, Kampala, Uganda',
    maxQuantity: 99,
  });

  const SELECTORS = Object.freeze({
    productCards: '.product-card',
    filterButtons: '.filter-bar__btn',
    cartItemActions: 'button[data-action]',
  });

  const DELIVERY_ZONES = Object.freeze({
    pickup: Object.freeze({
      label: 'Pickup at Shop A05, King Fahad Plaza',
      fee: 0,
      farePending: false,
      hint: 'Collect your order from Shop A05, First Floor, King Fahad Plaza. There is no delivery charge.',
    }),
    central: Object.freeze({
      label: 'CBD, Kololo, Naguru, Bukoto or Ntinda',
      fee: 5000,
      farePending: false,
      hint: 'Delivery is UGX 5,000. Same-day dispatch may be available for orders confirmed before 1pm.',
    }),
    outer: Object.freeze({
      label: 'Kisaasi, Kira, Najjera, Rubaga or Muyenga',
      fee: 8000,
      farePending: false,
      hint: 'Delivery is UGX 8,000. Your rider will confirm the arrival estimate.',
    }),
    confirm: Object.freeze({
      label: 'Entebbe, Wakiso or another area',
      fee: 0,
      farePending: true,
      hint: 'The rider fare is not included yet. We will confirm it with you on WhatsApp before you decide.',
    }),
  });

  const state = {
    cart: [],
    drawerOpen: false,
    view: 'empty', // empty | active | receipt
    lastFocusedElement: null,
    previousBodyOverflow: '',
    quickViewCard: null,
    deliveryZone: '',
    deliveryFee: 0,
    deliveryFarePending: false,
  };

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  const elements = {
    filterButtons: $$(SELECTORS.filterButtons),
    productCards: $$(SELECTORS.productCards),
    openCart: $('#open-cart-btn'),
    closeCart: $('#close-cart-btn'),
    backdrop: $('#cart-backdrop'),
    drawer: $('#cart-drawer'),
    cartCount: $('#cart-count'),
    drawerSubtitle: $('#cart-drawer-subtitle'),
    drawerItemCount: $('#drawer-item-count'),
    emptyView: $('#cart-empty-view'),
    activeView: $('#cart-active-view'),
    receiptView: $('#cart-receipt-view'),
    cartItems: $('#cart-items-container'),
    subtotal: $('#cart-subtotal'),
    deliveryFee: $('#cart-delivery-fee'),
    total: $('#cart-total'),
    form: $('#checkout-form'),
    name: $('#customer-name'),
    phone: $('#customer-phone'),
    location: $('#customer-location'),
    locationLabel: $('#customer-location-label'),
    deliveryZone: $('#delivery-zone'),
    deliveryZoneHint: $('#delivery-zone-hint'),
    notes: $('#customer-notes'),
    phoneValidIcon: $('#phone-valid-icon'),
    phoneHint: $('#phone-hint'),
    formStatus: $('#form-status-text'),
    submit: $('#pay-now-btn'),
    continueShopping: $('#continue-shopping-btn'),
    receiptHeading: $('#cart-receipt-heading'),
    receiptName: $('#receipt-customer-name'),
    receiptOrderId: $('#receipt-order-id'),
    receiptTotal: $('#receipt-grand-total'),
    receiptSubtotal: $('#receipt-subtotal'),
    receiptDeliveryFee: $('#receipt-delivery-fee'),
    receiptContact: $('#receipt-contact'),
    receiptAddress: $('#receipt-address'),
    receiptDeliveryLabel: $('#receipt-delivery-label'),
    receiptNotes: $('#receipt-notes'),
    receiptItems: $('#receipt-items-list'),
    receiptRetry: $('#receipt-wa-retry-link'),
    catalog: $('#catalog'),
    floatingWhatsApp: $('.whatsapp-float'),
    footerWhatsApp: $('.site-footer__whatsapp'),
    footerWhatsAppItem: $('[data-whatsapp-item]'),
    instagramItem: $('[data-instagram-item]'),
    instagramLink: $('[data-store-instagram-link]'),
    menuToggle: $('#menu-toggle'),
    navMenu: $('#primary-menu'),
    menuBackdrop: $('#mobile-menu-backdrop'),
    quickViewDialog: $('#quick-view'),
    quickViewClose: $('#quick-view-close'),
    quickViewImage: $('#quick-view-image'),
    quickViewTitle: $('#quick-view-title'),
    quickViewSelected: $('#quick-view-selected'),
    quickViewDescription: $('#quick-view-description'),
    quickViewPrice: $('#quick-view-price'),
    quickViewDimensions: $('#quick-view-dimensions'),
    quickViewInside: $('#quick-view-inside'),
    quickViewLaptop: $('#quick-view-laptop'),
    quickViewMaterial: $('#quick-view-material'),
    quickViewAdd: $('#quick-view-add'),
  };

  /* Page setup and shared utilities ------------------------------------- */
  function assertRequiredElements() {
    const required = [
      'openCart', 'closeCart', 'backdrop', 'drawer', 'cartCount',
      'drawerSubtitle', 'drawerItemCount', 'emptyView', 'activeView',
      'receiptView', 'cartItems', 'subtotal', 'deliveryFee', 'total',
      'form', 'name', 'phone', 'location', 'locationLabel', 'deliveryZone',
      'deliveryZoneHint', 'notes', 'phoneValidIcon',
      'phoneHint', 'formStatus', 'submit', 'continueShopping',
      'receiptHeading', 'receiptName', 'receiptOrderId', 'receiptTotal',
      'receiptSubtotal', 'receiptDeliveryFee', 'receiptContact', 'receiptAddress',
      'receiptDeliveryLabel', 'receiptNotes', 'receiptItems', 'receiptRetry', 'catalog',
      'menuToggle', 'navMenu', 'menuBackdrop', 'quickViewDialog', 'quickViewClose',
      'quickViewImage', 'quickViewTitle', 'quickViewSelected', 'quickViewDescription',
      'quickViewPrice', 'quickViewDimensions', 'quickViewInside', 'quickViewLaptop',
      'quickViewMaterial', 'quickViewAdd',
    ];
    const missing = required.filter((key) => !elements[key]);

    if (missing.length) {
      throw new Error(`Kampala Carry: missing page elements: ${missing.join(', ')}`);
    }
  }

  function formatUGX(amount) {
    return `UGX ${Number(amount).toLocaleString('en-US')}`;
  }

  function parsePrice(priceText) {
    const amount = Number(String(priceText).replace(/[^\d]/g, ''));
    return Number.isFinite(amount) ? amount : 0;
  }

  function normalizePhone(value) {
    return value.replace(/[\s\-().]/g, '');
  }

  function isValidUgandanPhone(value) {
    return /^(?:07\d{8}|\+2567\d{8}|2567\d{8})$/.test(normalizePhone(value));
  }

  function isConfiguredWhatsAppNumber() {
    return /^2567\d{8}$/.test(CONFIG.whatsappNumber);
  }

  function getItemCount() {
    return state.cart.reduce((total, item) => total + item.quantity, 0);
  }

  function getSubtotal() {
    return state.cart.reduce((total, item) => total + item.price * item.quantity, 0);
  }

  function getSelectedDeliveryZone() {
    return DELIVERY_ZONES[state.deliveryZone] || null;
  }

  function getDeliveryFeeText(zone = getSelectedDeliveryZone()) {
    if (!zone) return 'Choose an area';
    if (zone.farePending) return 'To confirm on WhatsApp';
    if (state.deliveryZone === 'pickup') return 'Free · shop pickup';
    return formatUGX(zone.fee);
  }

  function getEstimatedTotalText(subtotal = getSubtotal()) {
    if (!state.deliveryZone) return 'Choose an area';
    const amount = subtotal + state.deliveryFee;
    return `${formatUGX(amount)}${state.deliveryFarePending ? ' + rider fare' : ''}`;
  }

  function updateDeliveryZone() {
    const zone = getSelectedDeliveryZone();
    state.deliveryFee = zone ? zone.fee : 0;
    state.deliveryFarePending = Boolean(zone?.farePending);

    const pickupSelected = state.deliveryZone === 'pickup';
    elements.location.required = !pickupSelected;
    elements.locationLabel.textContent = pickupSelected
      ? 'Pickup note (optional)'
      : 'Delivery address / landmark *';
    elements.location.placeholder = pickupSelected
      ? 'Optional: when you plan to collect your order'
      : state.deliveryZone === 'confirm'
        ? 'Enter your area and a nearby landmark'
        : 'e.g. Ntinda, near Acacia Mall';
    elements.location.autocomplete = pickupSelected ? 'off' : 'street-address';
    elements.deliveryZoneHint.textContent = zone
      ? zone.hint
      : 'Choose an option to calculate delivery or pickup.';

    render();
  }

  function getOrderDeliveryText(order) {
    if (order.deliveryZone === 'pickup') return 'No delivery charge — customer pickup at Shop A05';
    if (order.deliveryFarePending) return 'Rider fare to be confirmed on WhatsApp';
    return formatUGX(order.deliveryFee);
  }

  function getOrderTotalText(order) {
    return `${formatUGX(order.subtotal + order.deliveryFee)}${order.deliveryFarePending ? ' + rider fare' : ''}`;
  }

  function createOrderId() {
    const token = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
    return `KC-${token}`;
  }

  /* Contact links -------------------------------------------------------- */
  function syncContactLinks() {
    const whatsappIsReady = isConfiguredWhatsAppNumber();
    const whatsappUrl = whatsappIsReady ? `https://wa.me/${CONFIG.whatsappNumber}` : '';

    [elements.floatingWhatsApp, elements.footerWhatsApp].forEach((link) => {
      if (!link) return;
      link.hidden = !whatsappIsReady;
      if (whatsappIsReady) link.href = whatsappUrl;
    });

    if (elements.footerWhatsAppItem) {
      elements.footerWhatsAppItem.hidden = !whatsappIsReady;
    }

    if (elements.instagramItem && elements.instagramLink) {
      const instagramIsReady = Boolean(CONFIG.instagramUrl);
      elements.instagramItem.hidden = !instagramIsReady;

      if (instagramIsReady) {
        elements.instagramLink.href = CONFIG.instagramUrl;
        elements.instagramLink.target = '_blank';
        elements.instagramLink.rel = 'noopener noreferrer';
      }
    }
  }

  /* Product catalogue ---------------------------------------------------- */
  function setProductImage(card, source, color) {
    const image = $('.product-card__image', card);
    if (!image || !source) return;

    image.hidden = false;
    image.dataset.fallbackAttempted = 'false';
    $('.product-card__media', card)?.classList.remove('is-image-unavailable');
    image.src = source;

    const productName = $('.product-card__title', card)?.textContent.trim() || 'Bag';
    image.alt = `${productName} in ${color}`;
  }

  function selectProductColor(card, swatch) {
    const color = swatch.getAttribute('aria-label') || 'Standard';
    const image = $('.product-card__image', card);
    const defaultImage = image?.dataset.defaultImage || '';
    const nextImage = swatch.dataset.image || defaultImage;

    $$('.product-card__swatch', card).forEach((button) => {
      const isSelected = button === swatch;
      button.classList.toggle('product-card__swatch--active', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    });

    const colorLabel = $('.product-card__color-name', card);
    if (colorLabel) colorLabel.textContent = color;
    setProductImage(card, nextImage, color);
  }

  function initializeProductImages() {
    elements.productCards.forEach((card) => {
      const image = $('.product-card__image', card);
      if (!image) return;

      image.dataset.defaultImage = image.getAttribute('src') || '';
      image.dataset.fallbackAttempted = 'false';

      image.addEventListener('error', () => {
        const currentSource = image.getAttribute('src');
        const defaultSource = image.dataset.defaultImage;

        if (currentSource && currentSource !== defaultSource
          && image.dataset.fallbackAttempted !== 'true') {
          image.dataset.fallbackAttempted = 'true';
          const color = $('.product-card__color-name', card)?.textContent.trim() || 'Standard';
          setProductImage(card, defaultSource, color);
          image.dataset.fallbackAttempted = 'true';
          return;
        }

        image.hidden = true;
        $('.product-card__media', card)?.classList.add('is-image-unavailable');
      });
    });
  }

  function handleFilterClick(selectedButton) {
    const selectedCategory = selectedButton.dataset.category || 'all';
    const productGrid = $('#product-grid');
    productGrid?.classList.toggle('is-filtered', selectedCategory !== 'all');

    elements.filterButtons.forEach((button) => {
      const isSelected = button === selectedButton;
      button.classList.toggle('filter-bar__btn--active', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    });

    elements.productCards.forEach((card) => {
      const matches = selectedCategory === 'all' || card.dataset.category === selectedCategory;
      card.hidden = !matches;
    });
  }


  /* Product quick view --------------------------------------------------- */
  function openQuickView(card) {
    if (!card || !elements.quickViewDialog) return;

    const image = $('.product-card__image', card);
    const title = $('.product-card__title', card)?.textContent.trim() || 'Bag';
    const description = $('.product-card__desc', card)?.textContent.trim() || '';
    const price = $('.product-card__price', card)?.textContent.trim() || '';
    const color = $('.product-card__swatch--active', card)?.getAttribute('aria-label')
      || $('.product-card__color-name', card)?.textContent.trim()
      || 'Standard';

    elements.quickViewImage.src = card.dataset.quickImage || image?.getAttribute('src') || '';
    elements.quickViewImage.alt = image?.alt || `${title} in ${color}`;
    elements.quickViewTitle.textContent = title;
    elements.quickViewDescription.textContent = description;
    elements.quickViewPrice.textContent = price;
    elements.quickViewSelected.textContent = `Selected colour: ${color}`;
    elements.quickViewDimensions.textContent = card.dataset.dimensions || 'Ask us for exact measurements.';
    elements.quickViewInside.textContent = card.dataset.inside || 'Ask us about the pocket layout.';
    elements.quickViewLaptop.textContent = card.dataset.laptop || 'Please check with us before ordering.';
    elements.quickViewMaterial.textContent = card.dataset.material || 'Material and empty weight details are available on request.';

    state.quickViewCard = card;
    if (!elements.quickViewDialog.open) elements.quickViewDialog.showModal();
  }

  function closeQuickView() {
    if (elements.quickViewDialog?.open) elements.quickViewDialog.close();
    state.quickViewCard = null;
  }

  function setMobileMenu(isOpen, { restoreFocus = true } = {}) {
    if (!elements.navMenu || !elements.menuToggle) return;

    elements.navMenu.classList.toggle('is-open', isOpen);
    elements.menuToggle.setAttribute('aria-expanded', String(isOpen));
    elements.menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    elements.menuBackdrop.hidden = !isOpen;
    document.body.classList.toggle('mobile-menu-open', isOpen);

    if (isOpen) {
      $('.navbar__link', elements.navMenu)?.focus();
    } else if (restoreFocus) {
      elements.menuToggle.focus();
    }
  }

  /* Shopping bag --------------------------------------------------------- */
  function addProductToCart(card) {
    const productId = card.dataset.productId;
    const title = $('.product-card__title', card)?.textContent.trim() || 'Bag';
    const price = parsePrice($('.product-card__price', card)?.textContent || '0');
    const image = $('.product-card__image', card);
    const selectedSwatch = $('.product-card__swatch--active', card);
    const color = selectedSwatch?.getAttribute('aria-label')
      || $('.product-card__color-name', card)?.textContent.trim()
      || 'Standard';

    if (!productId || price <= 0) {
      console.error(`Kampala Carry: product details are incomplete for “${title}”.`);
      return;
    }

    const colorKey = color.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const itemId = `${productId}-${colorKey}`;
    const existingItem = state.cart.find((item) => item.id === itemId);

    if (existingItem) {
      if (existingItem.quantity >= CONFIG.maxQuantity) return;
      existingItem.quantity += 1;
    } else {
      state.cart.push({
        id: itemId,
        productId,
        title,
        color,
        price,
        image: image?.getAttribute('src') || '',
        quantity: 1,
      });
    }

    state.view = 'active';
    render();
    openDrawer();
  }

  function createCartAction(action, item, label, visibleText) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = action === 'remove' ? 'cart-item__remove' : '';
    button.dataset.action = action;
    button.dataset.id = item.id;
    button.setAttribute('aria-label', label);
    button.textContent = visibleText;
    return button;
  }

  function renderCartItems() {
    elements.cartItems.replaceChildren();

    state.cart.forEach((item) => {
      const article = document.createElement('article');
      article.className = 'cart-item';

      const image = document.createElement('img');
      image.className = 'cart-item__img';
      image.src = item.image;
      image.alt = item.title;
      image.loading = 'lazy';
      image.addEventListener('error', () => {
        const placeholder = document.createElement('div');
        placeholder.className = 'cart-item__img cart-item__img--placeholder';
        placeholder.setAttribute('aria-hidden', 'true');
        image.replaceWith(placeholder);
      }, { once: true });

      const details = document.createElement('div');
      const title = document.createElement('h4');
      title.className = 'cart-item__title';
      title.textContent = item.title;

      const meta = document.createElement('p');
      meta.className = 'cart-item__meta';
      meta.textContent = `Color: ${item.color}`;

      const price = document.createElement('strong');
      price.className = 'cart-item__price';
      price.textContent = formatUGX(item.price * item.quantity);

      const quantity = document.createElement('div');
      quantity.className = 'cart-item__qty';

      const decrease = createCartAction('decrease', item, `Remove one ${item.title}`, '−');
      const count = document.createElement('span');
      count.textContent = String(item.quantity);
      count.setAttribute('aria-label', `Quantity ${item.quantity}`);
      const increase = createCartAction('increase', item, `Add one ${item.title}`, '+');
      increase.disabled = item.quantity >= CONFIG.maxQuantity;
      quantity.append(decrease, count, increase);

      const remove = createCartAction('remove', item, `Remove ${item.title} from your bag`, 'Remove');
      details.append(title, meta, price, quantity);
      article.append(image, details, remove);
      elements.cartItems.append(article);
    });
  }

  function handleCartItemAction(event) {
    const button = event.target instanceof Element
      ? event.target.closest(SELECTORS.cartItemActions)
      : null;
    if (!button || button.disabled) return;

    const item = state.cart.find((candidate) => candidate.id === button.dataset.id);
    if (!item) return;

    switch (button.dataset.action) {
      case 'increase':
        if (item.quantity < CONFIG.maxQuantity) item.quantity += 1;
        break;
      case 'decrease':
        item.quantity -= 1;
        break;
      case 'remove':
        item.quantity = 0;
        break;
      default:
        return;
    }

    if (item.quantity <= 0) {
      state.cart = state.cart.filter((candidate) => candidate.id !== item.id);
    }

    if (!state.cart.length) state.view = 'empty';
    render();

    if (state.view === 'empty' && state.drawerOpen) elements.closeCart.focus();
  }

  /* Checkout and WhatsApp ------------------------------------------------ */
  function getWhatsAppOrderUrl(order) {
    const itemLines = order.items.map((item) =>
      `• ${item.quantity} × ${item.title} (${item.color}) — ${formatUGX(item.price * item.quantity)}`,
    ).join('\n');

    const message = [
      'Hello Kampala Carry, I would like to place an order:',
      '',
      `Order reference: ${order.orderId}`,
      'Items:',
      itemLines,
      '',
      `Subtotal: ${formatUGX(order.subtotal)}`,
      `Delivery / pickup: ${getOrderDeliveryText(order)}`,
      `${order.deliveryFarePending ? 'Estimated total' : 'Total'}: ${getOrderTotalText(order)}`,
      `Delivery area: ${order.deliveryZoneLabel}`,
      '',
      'Customer details:',
      `Name: ${order.customer.name}`,
      `Phone: ${order.customer.phone}`,
      `Location: ${order.customer.location}`,
      `Notes: ${order.customer.notes || 'None'}`,
    ].join('\n');

    return `https://wa.me/${CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
  }

  function validateForm() {
    const hasItems = state.cart.length > 0;
    const nameIsValid = elements.name.value.trim().length >= 2;
    const rawPhone = elements.phone.value.trim();
    const phoneIsValid = isValidUgandanPhone(rawPhone);
    const zoneIsValid = Boolean(getSelectedDeliveryZone());
    const locationIsValid = state.deliveryZone === 'pickup'
      || elements.location.value.trim().length >= 3;
    const detailsAreValid = hasItems && zoneIsValid && nameIsValid && phoneIsValid && locationIsValid;
    const whatsappIsReady = isConfiguredWhatsAppNumber();
    const canSubmit = detailsAreValid && whatsappIsReady && state.view === 'active';

    elements.phone.classList.toggle('is-valid', Boolean(rawPhone) && phoneIsValid);
    elements.phoneValidIcon.hidden = !(rawPhone && phoneIsValid);
    elements.phoneHint.textContent = !rawPhone
      ? 'Use a Ugandan number so our rider can reach you.'
      : phoneIsValid
        ? 'That number looks right.'
        : 'Enter a number such as 0772 123 456 or +256772123456.';

    elements.submit.disabled = !canSubmit;

    if (!hasItems) {
      elements.formStatus.textContent = 'Add a bag before continuing.';
    } else if (!whatsappIsReady) {
      elements.formStatus.textContent = 'The shop’s WhatsApp number has not been configured yet.';
    } else if (!zoneIsValid) {
      elements.formStatus.textContent = 'Choose pickup or a delivery area to calculate the charge.';
    } else if (canSubmit) {
      elements.formStatus.textContent = 'Your details are ready. Continue to WhatsApp to review the order.';
    } else {
      elements.formStatus.textContent = 'Please complete the required details to continue.';
    }

    return canSubmit;
  }

  function renderReceiptItems(order) {
    elements.receiptItems.replaceChildren();

    order.items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'cart-receipt__row';

      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.title;
      const meta = document.createElement('div');
      meta.className = 'cart-item__meta';
      meta.textContent = `${item.color} · Qty ${item.quantity}`;
      details.append(title, meta);

      const amount = document.createElement('span');
      amount.textContent = formatUGX(item.price * item.quantity);
      row.append(details, amount);
      elements.receiptItems.append(row);
    });
  }

  function populateReceipt(order) {
    elements.receiptName.textContent = order.customer.name.split(/\s+/)[0] || order.customer.name;
    elements.receiptOrderId.textContent = `ORDER ${order.orderId}`;
    elements.receiptSubtotal.textContent = formatUGX(order.subtotal);
    elements.receiptTotal.textContent = getOrderTotalText(order);
    elements.receiptDeliveryFee.textContent = getOrderDeliveryText(order);
    elements.receiptContact.textContent = `${order.customer.name} · ${order.customer.phone}`;
    elements.receiptDeliveryLabel.textContent = order.deliveryZone === 'pickup'
      ? 'Collecting from'
      : 'Delivering to';
    elements.receiptAddress.textContent = order.customer.location;
    elements.receiptNotes.hidden = !order.customer.notes;
    elements.receiptNotes.textContent = order.customer.notes ? `Note: ${order.customer.notes}` : '';
    elements.receiptRetry.href = getWhatsAppOrderUrl(order);

    renderReceiptItems(order);
    state.view = 'receipt';
    render();
    elements.receiptHeading.focus();
  }

  async function sendOrderEmail(order) {
    if (!CONFIG.web3formsAccessKey) return;

    const itemSummary = order.items.map((item) =>
      `${item.quantity} × ${item.title} (${item.color}) — ${formatUGX(item.price * item.quantity)}`,
    ).join('\n');

    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        access_key: CONFIG.web3formsAccessKey,
        subject: `New Kampala Carry order ${order.orderId}`,
        order_id: order.orderId,
        customer_name: order.customer.name,
        customer_phone: order.customer.phone,
        delivery_zone: order.deliveryZoneLabel,
        delivery_fee: getOrderDeliveryText(order),
        delivery_location: order.customer.location,
        delivery_notes: order.customer.notes || 'None',
        items: itemSummary,
        total: getOrderTotalText(order),
      }),
    });

    if (!response.ok) throw new Error(`Order notification failed (${response.status}).`);
    const result = await response.json();
    if (!result.success) throw new Error(result.message || 'The order notification was not accepted.');
  }

  function handleCheckout(event) {
    event.preventDefault();
    if (state.view !== 'active' || !validateForm()) return;

    const subtotal = getSubtotal();
    const order = {
      orderId: createOrderId(),
      items: state.cart.map((item) => ({ ...item })),
      subtotal,
      deliveryZone: state.deliveryZone,
      deliveryZoneLabel: getSelectedDeliveryZone().label,
      deliveryFee: state.deliveryFee,
      deliveryFarePending: state.deliveryFarePending,
      total: subtotal + state.deliveryFee,
      customer: {
        name: elements.name.value.trim(),
        phone: elements.phone.value.trim(),
        location: state.deliveryZone === 'pickup'
          ? `${CONFIG.pickupAddress}${elements.location.value.trim() ? ` — ${elements.location.value.trim()}` : ''}`
          : elements.location.value.trim(),
        notes: elements.notes.value.trim(),
      },
    };

    // Open the hand-off directly from the submit event. The receipt also
    // includes a retry link for browsers that block the new tab.
    try {
      window.open(getWhatsAppOrderUrl(order), '_blank', 'noopener,noreferrer');
    } catch (error) {
      console.warn('Kampala Carry: WhatsApp could not be opened automatically.', error);
    }

    sendOrderEmail(order).catch((error) => {
      console.error('Kampala Carry: optional email notification failed.', error);
    });

    populateReceipt(order);
  }

  /* Drawer and keyboard interaction ------------------------------------- */
  function openDrawer() {
    if (state.drawerOpen) return;

    state.lastFocusedElement = document.activeElement;
    state.previousBodyOverflow = document.body.style.overflow;
    state.drawerOpen = true;
    elements.drawer.classList.add('is-open');
    elements.drawer.setAttribute('aria-hidden', 'false');
    elements.drawer.inert = false;
    elements.openCart.setAttribute('aria-expanded', 'true');
    elements.backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    elements.closeCart.focus();
  }

  function closeDrawer({ restoreFocus = true } = {}) {
    if (!state.drawerOpen) return;

    state.drawerOpen = false;
    elements.drawer.classList.remove('is-open');
    elements.drawer.setAttribute('aria-hidden', 'true');
    elements.drawer.inert = true;
    elements.openCart.setAttribute('aria-expanded', 'false');
    elements.backdrop.hidden = true;
    document.body.style.overflow = state.previousBodyOverflow;

    const previousTarget = state.lastFocusedElement;
    const canRestoreFocus = previousTarget
      && previousTarget.isConnected
      && !previousTarget.closest('[hidden]')
      && !previousTarget.disabled;

    if (restoreFocus) (canRestoreFocus ? previousTarget : elements.openCart).focus();
    state.lastFocusedElement = null;
  }

  function getFocusableDrawerElements() {
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'textarea:not([disabled])',
      'select:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');

    return $$(selector, elements.drawer).filter((element) => (
      !element.closest('[hidden]') && !element.hidden
    ));
  }

  function handleDrawerKeydown(event) {
    if (!state.drawerOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer();
      return;
    }

    if (event.key !== 'Tab') return;
    const focusable = getFocusableDrawerElements();
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const activeIndex = focusable.indexOf(document.activeElement);
    if (!elements.drawer.contains(document.activeElement) || activeIndex === -1) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && activeIndex === 0) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && activeIndex === focusable.length - 1) {
      event.preventDefault();
      first.focus();
    }
  }

  /* Event wiring and boot ------------------------------------------------ */
  function bindEvents() {
    elements.filterButtons.forEach((button) => {
      button.addEventListener('click', () => handleFilterClick(button));
    });

    elements.productCards.forEach((card) => {
      $$('.product-card__swatch', card).forEach((swatch) => {
        swatch.addEventListener('click', () => selectProductColor(card, swatch));
      });

      $('.product-card__add-btn', card)?.addEventListener('click', () => addProductToCart(card));
      const quickViewButton = $('.product-card__quick-view', card);
      if (quickViewButton) {
        const productName = $('.product-card__title', card)?.textContent.trim() || 'this bag';
        quickViewButton.setAttribute('aria-label', `Quick view ${productName}`);
        quickViewButton.addEventListener('click', () => openQuickView(card));
      }
    });

    elements.quickViewClose.addEventListener('click', closeQuickView);
    elements.quickViewDialog.addEventListener('click', (event) => {
      if (event.target === elements.quickViewDialog) closeQuickView();
    });
    elements.quickViewDialog.addEventListener('close', () => {
      state.quickViewCard = null;
    });
    elements.quickViewAdd.addEventListener('click', () => {
      const card = state.quickViewCard;
      if (!card) return;
      closeQuickView();
      addProductToCart(card);
    });

    elements.menuToggle.addEventListener('click', () => {
      setMobileMenu(elements.menuToggle.getAttribute('aria-expanded') !== 'true');
    });
    elements.menuBackdrop.addEventListener('click', () => setMobileMenu(false));
    $$('.navbar__link', elements.navMenu).forEach((link) => {
      link.addEventListener('click', () => setMobileMenu(false));
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && elements.menuToggle.getAttribute('aria-expanded') === 'true') {
        setMobileMenu(false);
      }
    });
    if (typeof window.matchMedia === 'function') {
      const desktopNavigation = window.matchMedia('(min-width: 700px)');
      const closeMenuOnDesktop = (event) => {
        if (event.matches) setMobileMenu(false, { restoreFocus: false });
      };

      if (typeof desktopNavigation.addEventListener === 'function') {
        desktopNavigation.addEventListener('change', closeMenuOnDesktop);
      } else if (typeof desktopNavigation.addListener === 'function') {
        // Safari versions before MediaQueryList.addEventListener.
        desktopNavigation.addListener(closeMenuOnDesktop);
      }
    }

    elements.openCart.addEventListener('click', () => {
      if (state.view !== 'receipt') state.view = state.cart.length ? 'active' : 'empty';
      render();
      openDrawer();
    });

    elements.closeCart.addEventListener('click', () => closeDrawer());
    elements.backdrop.addEventListener('click', () => closeDrawer());

    $('#explore-collection-btn')?.addEventListener('click', () => {
      closeDrawer({ restoreFocus: false });
      elements.catalog.focus({ preventScroll: true });
    });

    elements.continueShopping.addEventListener('click', () => {
      state.cart = [];
      elements.form.reset();
      state.deliveryZone = '';
      state.deliveryFee = 0;
      state.deliveryFarePending = false;
      updateDeliveryZone();
      state.view = 'empty';
      render();
      closeDrawer({ restoreFocus: false });
      elements.openCart.focus();
    });

    elements.cartItems.addEventListener('click', handleCartItemAction);

    [elements.name, elements.phone, elements.location].forEach((input) => {
      input.addEventListener('input', validateForm);
    });
    elements.deliveryZone.addEventListener('change', () => {
      const previouslyPickup = state.deliveryZone === 'pickup';
      const nextZone = elements.deliveryZone.value;
      const nextIsPickup = nextZone === 'pickup';
      if (previouslyPickup !== nextIsPickup) elements.location.value = '';
      state.deliveryZone = nextZone;
      updateDeliveryZone();
    });

    elements.form.addEventListener('submit', handleCheckout);
    document.addEventListener('keydown', handleDrawerKeydown);
  }

  function render() {
    const itemCount = getItemCount();
    elements.cartCount.textContent = String(itemCount);
    elements.cartCount.hidden = itemCount === 0;
    elements.cartCount.setAttribute('aria-label', `${itemCount} ${itemCount === 1 ? 'item' : 'items'} in your bag`);
    elements.openCart.setAttribute('aria-label', `Open shopping bag, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`);
    elements.drawerSubtitle.hidden = itemCount === 0;
    elements.drawerItemCount.textContent = `${itemCount} ${itemCount === 1 ? 'ITEM' : 'ITEMS'}`;

    elements.drawer.dataset.view = state.view;
    elements.emptyView.hidden = state.view !== 'empty';
    elements.activeView.hidden = state.view !== 'active';
    elements.receiptView.hidden = state.view !== 'receipt';

    renderCartItems();
    const subtotal = getSubtotal();
    elements.subtotal.textContent = formatUGX(subtotal);
    elements.deliveryFee.textContent = getDeliveryFeeText();
    elements.total.textContent = state.cart.length
      ? getEstimatedTotalText(subtotal)
      : formatUGX(0);
    validateForm();
  }

  function initialize() {
    assertRequiredElements();
    elements.drawer.inert = true;
    elements.drawer.setAttribute('aria-hidden', 'true');
    elements.backdrop.hidden = true;
    initializeProductImages();
    syncContactLinks();
    bindEvents();
    render();

    if (!isConfiguredWhatsAppNumber()) {
      console.warn('Kampala Carry: add the store WhatsApp number in CONFIG before accepting orders.');
    }
    if (!CONFIG.instagramUrl) {
      console.info('Kampala Carry: Instagram is hidden until a store profile URL is added in CONFIG.');
    }
  }

  try {
    initialize();
  } catch (error) {
    console.error(error);
  }
})();
