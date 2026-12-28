/* =========================
   🔗 BACKEND CONFIG
========================= */
const API_BASE = window.API_BASE;

/* =========================
   ── GLOBAL DATA
========================= */
let ALL_PRODUCTS = [];
let filteredProducts = [];
let SLIDES = [];
let currentSlide = 0;
let sliderInterval = null;
let sliderPaused = false;

/* PAGINATION */
let currentPage = 1;
let perPage = 12;

/* SERVICE WORKER REGISTRATION (Clean URLs) */
if ('serviceWorker' in navigator) {
    const registerSW = () => {
        navigator.serviceWorker.register('/sw.js').catch(err => {
            console.warn('SW registration skipped:', err);
        });
    };
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        registerSW();
    } else {
        window.addEventListener('load', registerSW);
    }
}

/* PRODUCT LIST PAGE = 12 */
if (
    window.location.pathname
        .includes("product-list")
) {
    perPage = 12;
}
/* DYNAMIC CATEGORY */
let ALL_CATEGORIES = [];

/* =========================
   ── HELPERS
========================= */
function makeSlug(text) {
    return text
        ?.toString()
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

/* =========================
   ── STARS
========================= */
function mkStars(id, score, sz) {

    const el = document.getElementById(id);

    if (!el) return;

    el.innerHTML = "";
    el.style.cssText = "display:flex;gap:2px";

    for (let i = 1; i <= 5; i++) {

        const s = document.createElement("div");

        s.className = "star " + (
            i <= Math.floor(score)
                ? "f"
                : (i - score < 1 && score % 1 >= .5 ? "h" : "")
        );

        if (sz) {
            s.style.width = sz + "px";
            s.style.height = sz + "px";
        }

        el.appendChild(s);
    }
}

/* =========================
   ── DYNAMIC CATEGORY
========================= */
function loadCategories(products) {

    const select =
        document.getElementById("filterCategory");

    if (!select) return;

    const categories = [];

    products.forEach(p => {

        let cat = "";

        if (typeof p.category === "object") {
            cat =
                p.category?.name ||
                "";
        } else {
            cat = p.category || "";
        }

        if (
            cat &&
            !categories.includes(cat)
        ) {
            categories.push(cat);
        }
    });

    ALL_CATEGORIES = categories;

    select.innerHTML = `
        <option value="all">
            All
        </option>
    `;

    categories.forEach(cat => {

        select.innerHTML += `
            <option value="${cat}">
                ${cat}
            </option>
        `;
    });
}

/* =========================
   ── HERO SLIDER (now backend-driven — manual + product slides)
========================= */
async function loadHeroSlider() {

    const slider = document.querySelector(".hero-slider");
    if (!slider) return;

    try {
        const res = await fetch(`${API_BASE}/api/ecom/home-slider/`);
        const data = await res.json();

        if (data.status && Array.isArray(data.data)) {
            SLIDES = data.data;
        } else {
            SLIDES = [];
        }

        await addCampaignSlides();
        renderSlider();
        if (typeof window.hideLoader === "function") window.hideLoader();

    } catch (err) {
        console.error("HERO SLIDER LOAD ERROR:", err);
        SLIDES = [];
        renderSlider();
        if (typeof window.hideLoader === "function") window.hideLoader();
    }
}

async function addCampaignSlides() {
    try {
        if (!window.PWCampaign) return;
        const list = await PWCampaign.getList(true);
        const slides = list
            .filter(c => c.show_in_slider && (c.status === "live" || c.status === "upcoming"))
            .filter(c => c.status !== "live" || Date.parse(c.end_at) > PWCampaign.now())
            .map(c => ({
                is_campaign: true,
                slug: c.slug,
                status: c.status,
                start_at: c.start_at,
                end_at: c.end_at,
                title: c.hero_title || c.title,
                image: c.banner_desktop || c.thumbnail || c.banner_mobile || null,
                url: PWCampaign.campaignUrl(c.slug),
                button_name: c.hero_button_text || "Shop Now",
                price: null
            }));
        SLIDES = slides.concat(SLIDES.filter(s => !s.is_campaign));
    } catch (e) {
        console.error("CAMPAIGN SLIDES ERROR:", e);
    }
}

document.addEventListener("pwcampaign:expired", e => {
    const el = e.detail && e.detail.el;
    if (!el || !el.closest || !el.closest(".hero-slider")) return;
    setTimeout(loadHeroSlider, 1500);
});

function renderSlider() {

    const slider = document.querySelector(".hero-slider");

    if (!slider) return;

    if (!SLIDES.length) {
        slider.innerHTML = "";
        return;
    }

    currentSlide = 0;

    let dots = "";

    const slidesHTML = SLIDES.map((s, i) => {

        dots += `
            <span onclick="goSlide(${i})"
                class="${i === 0 ? "active" : ""}">
            </span>
        `;

        let image = s.image
            ? (s.image.startsWith("http")
                ? s.image
                : API_BASE + s.image)
            : "";

        let priceHTML = s.price
            ? `<p>৳ ${s.price}</p>`
            : "";

        if (s.is_campaign && window.PWCampaign) {
            const live = s.status === "live";
            priceHTML = `<p class="slide-sub">${live ? "Live now" : "Coming soon"}</p>
                <span class="slide-count" ${PWCampaign.countAttrs(live ? s.end_at : s.start_at, live ? "full-end" : "full-start", live ? "end" : "start", s.slug)}></span>`;
        }

        return `
        <div class="slide ${s.is_campaign ? "slide-campaign " : ""}${i === 0 ? "active" : ""}">

            <div class="slide-content">

                <div class="slide-text">

                    <h2>${s.title || ""}</h2>

                    ${priceHTML}

                    <button onclick="goSliderLink('${s.url}')">
                        ${s.button_name || "Shop Now"}
                    </button>

                </div>

                <div class="slide-img">
                    <img src="${image}" alt="${s.title || ""}">
                </div>

            </div>

        </div>
        `;
    }).join("");

    slider.innerHTML = `
        ${slidesHTML}

        <button class="slide-prev" onclick="prevSlide()">‹</button>
        <button class="slide-next" onclick="nextSlide()">›</button>

        <div class="slider-dots">
            ${dots}
        </div>
    `;

    startSliderAuto();
    if (window.PWCampaign) PWCampaign.tick();
}

function goSliderLink(url) {
    if (!url || url === "#") return;
    window.location.href = url;
}

function startSliderAuto() {

    if (sliderInterval) {
        clearInterval(sliderInterval);
    }

    const sliderEl = document.querySelector(".hero-slider");

    if (!sliderEl) return;

    sliderInterval = setInterval(() => {

        if (sliderPaused) return;

        if (SLIDES.length > 0) {
            nextSlide();
        }

    }, 3000);
}

/* =========================
   ── SLIDER CONTROLS
========================= */
function showSlide(i) {

    const slides = document.querySelectorAll(".slide");
    const dots = document.querySelectorAll(".slider-dots span");

    if (!slides.length) return;

    slides.forEach(s => s.classList.remove("active"));
    dots.forEach(d => d.classList.remove("active"));

    currentSlide = (i + slides.length) % slides.length;

    slides[currentSlide].classList.add("active");

    if (dots[currentSlide]) {
        dots[currentSlide].classList.add("active");
    }
}

function nextSlide() {
    showSlide(currentSlide + 1);
}

function prevSlide() {
    showSlide(currentSlide - 1);
}

function goSlide(i) {
    showSlide(i);
}

/* =========================
   ── PRODUCTS GRID
========================= */
function renderProducts(products) {

    const grid = document.getElementById("productsGrid");
    if (!grid) return;

    grid.innerHTML = "";

    if (!products.length) {
        grid.innerHTML = `<p>No products found</p>`;
        return;
    }

    products.forEach(p => {

        const slug = p.slug || makeSlug(p.name);

        let image = "";
        if (p.image) {
            image = p.image.startsWith("http") ? p.image : API_BASE + p.image;
        }

        const productName = p.name
            .split(' ').slice(0, 5).join(' ') + (p.name.split(' ').length > 5 ? '...' : '');

        const hasVariants = !!p.has_variants;

        grid.innerHTML += listProductCard(p);
    });
}

/* =========================
   ── LIST-PAGE CART CLICK (variant-aware)
========================= */
function handleListCartClick(productId, slug, hasVariants) {
    if (hasVariants) {
        sessionStorage.setItem("prompt_variant_on_load", "cart");
        if (typeof window.spaNavigate === 'function') {
            window.spaNavigate(`/product/${slug}`);
        } else {
            window.location.href = `/product/${slug}`;
        }
        return;
    }
    quickAddCart(productId);
}

/* =========================
   ── PAGINATION
========================= */
function goPage(page) {

    const totalPages =
        Math.ceil(filteredProducts.length / perPage);

    if (page < 1) page = 1;
    if (page > totalPages) page = totalPages;

    currentPage = page;

    const start =
        (page - 1) * perPage;

    const end =
        start + perPage;

    const pageData =
        filteredProducts.slice(start, end);

    renderProducts(pageData);
    renderPagination(totalPages);
}

function nextPage() {
    goPage(currentPage + 1);
}

function prevPage() {
    goPage(currentPage - 1);
}

function renderPagination(totalPages) {

    const box =
        document.getElementById("pageNumbers");

    if (!box) return;

    let html = "";

    for (let i = 1; i <= totalPages; i++) {

        html += `
            <button
                onclick="goPage(${i})"
                class="${i === currentPage ? "active" : ""}">

                ${i}

            </button>
        `;
    }

    box.innerHTML = html;
}

/* =========================
   ── FILTERS
========================= */
function applyFilters() {

    const cat =
        document.getElementById("filterCategory")?.value;

    const sort =
        document.getElementById("sortBy")?.value;

    let data = [...ALL_PRODUCTS];

    /* CATEGORY */
    if (
        cat &&
        cat !== "all"
    ) {

        data = data.filter(p => {

            let productCat = "";

            if (
                p.category &&
                typeof p.category === "object"
            ) {

                productCat =
                    p.category.name ||
                    p.category.title ||
                    "";

            } else {

                productCat =
                    p.category || "";
            }
            console.log("filter: ", productCat)
            return (
                productCat
                    .toString()
                    .trim()
                    .toLowerCase()
                ===
                cat
                    .toString()
                    .trim()
                    .toLowerCase()
            );
        });
    }

    /* PRICE LOW */
    if (sort === "price-low-high") {

        data.sort((a, b) => {
            return (
                Number(a.discount_price || a.price || 0)
                -
                Number(b.discount_price || b.price || 0)
            );
        });
    }

    /* PRICE HIGH */
    if (sort === "price-high-low") {

        data.sort((a, b) => {
            return (
                Number(b.discount_price || b.price || 0)
                -
                Number(a.discount_price || a.price || 0)
            );
        });
    }

    /* NEWEST */
    if (sort === "newest") {

        data.sort((a, b) => {
            return (b.id || 0) - (a.id || 0);
        });
    }

    /* POPULARITY */
    if (sort === "popularity") {

        data.sort((a, b) => {

            return (
                Number(b.total_sales || b.popularity || 0)
                -
                Number(a.total_sales || a.popularity || 0)
            );
        });
    }

    filteredProducts = data;

    goPage(1);
}

/* =========================
   ── OPEN PRODUCT
========================= */
function openProduct(slug) {
    if (!slug) return;
    try { sessionStorage.setItem("current_product_slug", slug); } catch (e) { }
    if (typeof window.spaNavigate === "function") {
        window.spaNavigate(`/product/${slug}`);
    } else {
        window.location.href = `/product/${slug}`;
    }
}

/* =========================
   ── CART COUNT (guest + logged-in)
========================= */
function updateCartCountFromBackend() {

    const dot = document.getElementById("cartDot");
    if (!dot) return;

    const token = localStorage.getItem("access") || localStorage.getItem("token");

    if (!token) {
        dot.textContent = typeof guestCartCount === "function" ? guestCartCount() : "0";
        return;
    }

    fetch(`${API_BASE}/cart/`, {
        headers: { "Authorization": `Bearer ${token}` }
    })
        .then(res => res.json())
        .then(data => {
            const items = data.data || data.results || data.cart_items || [];
            let total = 0;
            items.forEach(i => { total += i.quantity || 0; });
            dot.textContent = total;
        })
        .catch(console.error);
}

/* =========================
   ── WISHLIST COUNT
========================= */
async function updateWishlistCount() {

    const token =
        localStorage.getItem("access") ||
        localStorage.getItem("token");

    // Sync both desktop (#wishCount) and mobile bottom nav (#wishCountMob)
    const dots = [
        document.getElementById("wishCount"),
        document.getElementById("wishCountMob")
    ];

    const hasDot = dots.some(d => d !== null);
    if (!hasDot) return;

    const setCount = (val) => {
        dots.forEach(d => { if (d) d.textContent = val; });
    };

    if (!token) {
        setCount("0");
        return;
    }

    try {

        const res = await fetch(
            `${API_BASE}/wishlist/`,
            {
                headers: {
                    "Authorization": `Bearer ${token}`
                }
            }
        );

        const data = await res.json();

        if (
            data.status &&
            Array.isArray(data.data)
        ) {
            setCount(data.data.length);
        }
        else {
            setCount("0");
        }

    }
    catch (err) {

        console.error(
            "Wishlist Count Error:",
            err
        );

        setCount("0");
    }
}

/* =========================
   ── QUICK ADD CART (guest + logged-in, simple products only)
========================= */
window.__CAMP_LISTING = window.__CAMP_LISTING || {};

function cardPriceHtml(p) {
    const c = p.campaign_listing;
    if (!c || !(Number(c.campaign_price) > 0)) {
        return `৳ ${p.discount_price || p.price} <span class="price-orig">৳ ${p.price}</span>`;
    }
    window.__CAMP_LISTING[p.id] = p;
    const hasStrike = Number(c.strike_price) > Number(c.campaign_price);
    return `৳ ${c.campaign_price} ${hasStrike ? `<span class="price-orig">৳ ${c.strike_price}</span>` : ""}`;
}

function campCornerHtml(text, big, id) {
    const parts = String(text).split(" · ");
    const inner = parts.length > 1
        ? `<small>${parts[0]}</small><span>${parts.slice(1).join(" · ")}</span>`
        : `<span>${text}</span>`;
    return `<span${id ? ` id="${id}"` : ""} class="camp-corner${big ? " camp-corner-lg" : ""}"><span class="camp-band">${inner}</span></span>`;
}

function cardBadgeHtml(p) {
    const c = p.campaign_listing;
    if (!c || !c.badge_text || !(Number(c.strike_price) > Number(c.campaign_price))) return "";
    return campCornerHtml(c.badge_text);
}

function autoCampaignSnapshot(p) {
    const c = p.campaign_listing;
    const camp = Number(c.campaign_price);
    const strike = Number(c.strike_price);
    return {
        name: p.name,
        image: p.image || "",
        price: strike > camp ? strike : Number(p.price),
        discount_price: camp,
        campaign: c.campaign_slug,
        campaign_price: camp,
        surface: c.campaign_surface || "ecom",
        is_customized: p.customization_mode === "mandatory",
        customization_price: p.customization_price || 0
    };
}

async function quickAddCart(productId, variantId = null, snapshot = null) {

    const token = localStorage.getItem("access") || localStorage.getItem("token");
    const product = ALL_PRODUCTS.find(p => p.id === productId) || window.__CAMP_LISTING[productId];
    if (!snapshot && product && product.campaign_listing) snapshot = autoCampaignSnapshot(product);

    const campaignSlug = snapshot?.campaign || null;

    GAAddToCartEvent({
        id: productId,
        name: snapshot?.name || product?.name || "",
        discount_price: snapshot?.discount_price ?? snapshot?.price ?? product?.discount_price ?? product?.price,
        ...(campaignSlug ? { campaign: campaignSlug, campaign_price: snapshot?.campaign_price ?? snapshot?.discount_price } : {})
    });

    if (!token) {
        guestCartAdd(productId, variantId, 1, snapshot || {
            name: product?.name || "",
            image: product?.image || "",
            price: product?.price || 0,
            discount_price: product?.discount_price || null,
        });
        toast("Added to cart 🛒");
        updateCartCountFromBackend();
        if (typeof loadCartItems === "function") loadCartItems();
        return;
    }

    try {
        const payload = { product_id: productId, quantity: 1 };
        if (variantId) payload.variant_id = variantId;
        if (campaignSlug) {
            payload.campaign = campaignSlug;
            if (snapshot?.surface) payload.surface = snapshot.surface;
        }

        const response = await fetch(`${API_BASE}/cart/add/`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (data.status) {
            toast("Added to cart 🛒");
            updateCartCountFromBackend();
            if (typeof loadCartItems === "function") loadCartItems();
        } else {
            toast(data.message || "Failed to add cart");
        }
    } catch (err) {
        console.error(err);
        toast("Something went wrong");
    }
}

/* =========================
   ── TOAST
========================= */
function toast(msg) {

    const c =
        document.getElementById("toast-container");

    if (!c) return;

    const el =
        document.createElement("div");

    el.className = "toast";
    el.textContent = msg;

    c.appendChild(el);

    setTimeout(() => {
        el.classList.add("show");
    }, 50);

    setTimeout(() => {

        el.classList.remove("show");

        setTimeout(() => {
            el.remove();
        }, 300);

    }, 2500);
}

/* =========================
   ── DRAWER
========================= */
function openDrw() {

    document
        .getElementById("drawer")
        ?.classList.add("on");

    document
        .getElementById("drawerOverlay")
        ?.classList.add("on");
}

function closeDrw() {

    document
        .getElementById("drawer")
        ?.classList.remove("on");

    document
        .getElementById("drawerOverlay")
        ?.classList.remove("on");
}

/* =========================
   AUTH BUTTON TOGGLE
========================= */
function updateAuthButtons() {

    const loggedIn =
        typeof isLoggedIn === "function"
            ? isLoggedIn()
            : false;

    const loginBtns =
        document.querySelectorAll(".login-btn");

    const accountBtns =
        document.querySelectorAll(".account-btn");

    if (loggedIn) {

        loginBtns.forEach(btn => {
            btn.style.display = "none";
        });

        accountBtns.forEach(btn => {
            btn.style.display = "";
        });

    } else {

        loginBtns.forEach(btn => {
            btn.style.display = "";
        });

        accountBtns.forEach(btn => {
            btn.style.display = "none";
        });
    }
}

/* =========================
   LOGOUT
========================= */
function logoutUser() {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    localStorage.removeItem("token");

    toast("Logged out ✅");

    setTimeout(() => {
        if (typeof window.spaNavigate === "function") {
            window.spaNavigate("/");
        } else {
            window.location.href = "/";
        }
    }, 500);
}

/* =========================
   GLOBAL NAVIGATION
========================= */
function openCart() {
    const drawer = document.getElementById("cartDrawer");
    const overlay = document.getElementById("cartDrawerOverlay");

    if (drawer && overlay) {
        drawer.classList.add("open");
        overlay.classList.add("open");
        document.body.classList.add("cart-drawer-open");

        if (typeof loadCartItems === "function") {
            loadCartItems();
        }
    } else {
        if (typeof window.spaNavigate === "function") {
            window.spaNavigate("/cart");
        } else {
            window.location.href = "/cart";
        }
    }
}

function closeCartDrawer() {
    const drawer = document.getElementById("cartDrawer");
    const overlay = document.getElementById("cartDrawerOverlay");
    drawer?.classList.remove("open");
    overlay?.classList.remove("open");
    document.body.classList.remove("cart-drawer-open");
}

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        closeCartDrawer();
    }
});

function openWishlist() {
    if (typeof window.spaNavigate === "function") {
        window.spaNavigate("/wishlist");
    } else {
        window.location.href = "/wishlist";
    }
}

function openSearch() {
    document.getElementById("searchOverlay")
        ?.classList.add("on");

    setTimeout(() => {
        document.getElementById("mobileSearchInput")?.focus();
    }, 100);
}

function closeSearch() {
    document.getElementById("searchOverlay")
        ?.classList.remove("on");
}

function applySearch(query) {

    query = query.toLowerCase().trim();

    if (!query) {
        filteredProducts = [...ALL_PRODUCTS];
    } else {
        filteredProducts = ALL_PRODUCTS.filter(p => {
            const n = p.name ? p.name.toLowerCase() : "";
            const cat = typeof p.category === 'object' ? (p.category?.name || "").toLowerCase() : (p.category || "").toLowerCase();
            const desc = p.description ? p.description.toLowerCase() : "";
            return n.includes(query) || cat.includes(query) || desc.includes(query);
        });
    }

    goPage(1);
}

function goSearch(query) {
    if (!query) return;

    if (typeof window.trackEvent === "function") {
        window.trackEvent("search", { query: query });
    }

    if (typeof window.spaNavigate === "function") {
        window.spaNavigate(`/product-list?search=${encodeURIComponent(query)}`);
    } else {
        window.location.href = `/product-list?search=${encodeURIComponent(query)}`;
    }
}

function bindSearch() {

    const searchInput = document.querySelector(".search-in");

    const mobileInput = document.getElementById("mobileSearchInput");
    const mobileBtn = document.getElementById("mobileSearchBtn");
    const closeBtn = document.getElementById("closeSearch");

    if (searchInput) {
        searchInput.onkeypress = (e) => {
            if (e.key === "Enter") {
                const q = searchInput.value.trim();
                if (q) goSearch(q);
            }
        };
    }

    if (mobileBtn && mobileInput) {

        mobileBtn.onclick = () => {
            const q = mobileInput.value.trim();
            if (q) goSearch(q);
        };

        mobileInput.onkeypress = (e) => {
            if (e.key === "Enter") {
                const q = mobileInput.value.trim();
                if (q) goSearch(q);
            }
        };
    }

    if (closeBtn) {
        closeBtn.onclick = closeSearch;
    }
}

/* =========================
   ── INIT
   NOTE: site-content.js owns loadSiteContent() / nav / footer / social /
   news rendering. It's called from loadComponents.js's initComponents()
   after footer-container is injected. Do NOT redefine loadSiteContent()
   or renderNavMenuLinks() here — a duplicate here will silently
   overwrite the real one depending on script load order and the footer
   links will stop rendering (this is what broke login.html).
========================= */
window.addEventListener("DOMContentLoaded", () => {

    updateAuthButtons();

    updateCartCountFromBackend();

    updateWishlistCount();

    document.querySelector(".logout-btn")?.addEventListener("click", (e) => {
        e.preventDefault();
        logoutUser();
    });

    if (
        document.getElementById("productsGrid")
    ) {
        loadProducts();
    }

    if (document.getElementById("DropSholderProductsGrid")) {
        featureSectionAdd();
    }

    if (document.querySelector(".hero-slider")) {
        loadHeroSlider();
    }

    const sliderEl = document.querySelector(".hero-slider");

    if (sliderEl) {

        sliderEl.addEventListener("mouseenter", () => {
            sliderPaused = true;
        });

        sliderEl.addEventListener("mouseleave", () => {
            sliderPaused = false;
        });
    }
});

/* ==========================================================
   GLOBAL LOADER 
========================================================== */
window.showLoader = function () {
    let loader = document.getElementById("global-loader");
    if (!loader) {
        loader = document.createElement("div");
        loader.id = "global-loader";
        loader.className = "global-loader";
        loader.innerHTML = '<img src="images/logo-loader.png" alt="Loading..." style="height: 60px; width: auto">';
        document.body.prepend(loader);
    }
    loader.classList.remove("hidden");
};

window.hideLoader = function () {
    const loader = document.getElementById("global-loader");
    if (loader) {
        loader.classList.add("hidden");
    }
};

window.addEventListener("load", () => {
    // Fallback: hide loader after 1 second if no specific API call does it
    setTimeout(() => {
        if (typeof window.hideLoader === "function") {
            window.hideLoader();
        }
    }, 1000);
});

/* ==========================================================
   DRAGGABLE FLOATING BUTTONS
========================================================== */
function makeDraggable(el, storageKey) {
    if (!el) return;

    const saved = localStorage.getItem(storageKey);
    if (saved) {
        try {
            const pos = JSON.parse(saved);
            el.style.left = pos.left;
            el.style.top = pos.top;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            el.style.transform = 'none';
        } catch (e) { }
    }

    let isDragging = false;
    let startX, startY, initialLeft, initialTop;
    let clickPrevented = false;

    el.addEventListener('click', function (e) {
        if (clickPrevented) {
            e.preventDefault();
            e.stopPropagation();
            clickPrevented = false;
        }
    }, true);

    function onStart(e) {
        if (e.type === 'mousedown' && e.button !== 0) return;

        isDragging = false;
        clickPrevented = false;

        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        startX = clientX;
        startY = clientY;

        const rect = el.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        el.style.transition = 'none';

        document.addEventListener('mousemove', onMove, { passive: false });
        document.addEventListener('mouseup', onEnd);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onEnd);
    }

    function onMove(e) {
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;

        const dx = clientX - startX;
        const dy = clientY - startY;

        if (!isDragging && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
            isDragging = true;
            clickPrevented = true;
        }

        if (isDragging) {
            if (e.cancelable) e.preventDefault();

            let newLeft = initialLeft + dx;
            let newTop = initialTop + dy;

            const maxX = window.innerWidth - el.offsetWidth;
            const maxY = window.innerHeight - el.offsetHeight;

            newLeft = Math.max(0, Math.min(newLeft, maxX));
            newTop = Math.max(0, Math.min(newTop, maxY));

            el.style.left = newLeft + 'px';
            el.style.top = newTop + 'px';
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            el.style.transform = 'none';
        }
    }

    function onEnd() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onEnd);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onEnd);

        if (isDragging) {
            el.style.transition = 'left 0.3s ease, top 0.3s ease';

            const rect = el.getBoundingClientRect();
            const w = window.innerWidth;
            const h = window.innerHeight;

            const distLeft = rect.left;
            const distRight = w - rect.right;

            const padding = 10;
            let percentTop = (rect.top / h) * 100;

            // Constrain top percentage so it doesn't go off screen
            percentTop = Math.max(0, Math.min(percentTop, 100));

            if (distLeft < distRight) {
                // Snap Left
                el.style.left = padding + 'px';
                el.style.top = percentTop + '%';
            } else {
                // Snap Right
                el.style.left = 'calc(100% - ' + (rect.width + padding) + 'px)';
                el.style.top = percentTop + '%';
            }

            setTimeout(() => {
                localStorage.setItem(storageKey, JSON.stringify({
                    left: el.style.left,
                    top: el.style.top
                }));
            }, 300);
        } else {
            el.style.transition = '';
        }
    }

    el.addEventListener('mousedown', onStart);
    el.addEventListener('touchstart', onStart, { passive: false });
}