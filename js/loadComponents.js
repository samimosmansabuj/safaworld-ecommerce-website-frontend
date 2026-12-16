async function loadComponent(id, file) {
    const el = document.getElementById(id);

    if (!el) {
        console.warn("Missing container:", id);
        return;
    }

    let dynamicTitle = "";
    if (id === "bc-br") {
        const titleEl = el.querySelector("title");
        if (titleEl) {
            dynamicTitle = titleEl.textContent;
        }
    }

    try {
        const cleanPath = file.replace(/^\/+/, '');
        const rootPath = '/' + cleanPath;

        // Attempt root-relative fetch first; fall back to relative path if root fails
        let resp = await fetch(rootPath);
        if (!resp.ok) {
            resp = await fetch(cleanPath);
        }
        if (!resp.ok) throw new Error(`Failed to fetch component: ${resp.status}`);

        const html = await resp.text();
        el.innerHTML = html;

        if (id === "bc-br" && dynamicTitle) {
            const bcCur = el.querySelector(".bc-cur");
            if (bcCur) {
                bcCur.textContent = dynamicTitle;
            }
        }
    } catch (err) {
        console.error(`Error loading component "${id}" from "${file}":`, err);
    }
}

/* =========================
   INIT COMPONENTS
========================= */
async function initComponents() {
    let pwaContainer = document.getElementById("pwa-install-container");
    if (!pwaContainer) {
        pwaContainer = document.createElement("div");
        pwaContainer.id = "pwa-install-container";
        document.body.appendChild(pwaContainer);
    }

    await Promise.allSettled([
        loadComponent("topnavbar-container", "/components/navbar.html"),
        loadComponent("global-loader", "/components/global-loader.html"),
        loadComponent("drawer-container", "/components/drawer.html"),
        loadComponent("toast-container", "/components/toast.html"),
        loadComponent("float-wa", "/components/float-wa.html"),
        loadComponent("float-cart", "/components/float-cart.html"),
        loadComponent("eco-container", "/components/eco-bar.html"),
        loadComponent("bc-br", "/components/breadcrumb.html"),
        loadComponent("pwa-install-container", "/components/pwa-install.html"),
        document.getElementById("footer-container") ? loadComponent("footer-container", "/components/footer.html") : Promise.resolve()
    ]);

    if (!window.PWCampaign && !document.querySelector('script[src*="campaign.js"]')) {
        const cmpScript = document.createElement("script");
        cmpScript.src = "js/campaign.js?v=60";
        document.body.appendChild(cmpScript);
    }
    if (!window.PWPopup && !document.querySelector('script[src*="popup.js"]')) {
        const popScript = document.createElement("script");
        popScript.src = "js/popup.js?v=60";
        document.body.appendChild(popScript);
    }

    setTimeout(() => {
        // Load Meta Manager if not already loaded
        if (typeof window.updateMetaTags !== "function") {
            const sm = document.createElement("script");
            sm.src = "js/meta-manager.js?v=60";
            document.head.appendChild(sm);
        }

        // Load PWA Installer if not already loaded
        if (typeof window.showPwaInstallPrompt !== "function") {
            const sp = document.createElement("script");
            sp.src = "js/pwa-installer.js?v=60";
            document.body.appendChild(sp);
        }

        // Ensure cart.js is loaded on any page
        if (typeof loadCartItems !== "function") {
            const s = document.createElement("script");
            s.src = "js/cart.js?v=60";
            s.onload = () => {
                if (typeof updateCartCountFromBackend === "function") updateCartCountFromBackend();
                if (typeof loadCartItems === "function") loadCartItems();
            };
            document.body.appendChild(s);
        } else {
            loadCartItems();
        }

        if (typeof bindSearch === "function") bindSearch();
        if (typeof updateAuthButtons === "function") updateAuthButtons();
        if (typeof updateCartCountFromBackend === "function") updateCartCountFromBackend();
        if (typeof updateWishlistCount === "function") updateWishlistCount();
        if (typeof loadSiteContent === "function") loadSiteContent();

        if (typeof makeDraggable === "function") {
            makeDraggable(document.querySelector(".float-cart-btn"), "floatCartPos");
            makeDraggable(document.querySelector(".float-wa-btn"), "floatWaPos");
        }

        // Set active state on mobile bottom nav based on current page
        setMobNavActive();
    }, 100);
}

/* =========================
   MOBILE BOTTOM NAV ACTIVE STATE
========================= */
function setMobNavActive() {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '') || "index.html";
    const page = path.split("/").pop() || "index.html";

    const nav = document.querySelector(".mob-bottom-nav");
    if (!nav) return;

    // Clear previous active state
    nav.querySelectorAll(".mob-nav-item").forEach(item => item.classList.remove("active"));

    // Map page patterns → item selectors
    const rules = [
        { match: ["index.html", "", "/", "index"], selector: ".mob-nav-home" },
        { match: ["product-list.html", "product-list", "all_product.html", "all_product"], selector: ".mob-nav-item:nth-child(4)" },
        { match: ["wishlist.html", "wishlist"], selector: ".mob-nav-item:nth-child(5)" },
        { match: ["contact-us.html", "contact-us"], selector: ".mob-nav-item:nth-child(1)" },
        { match: ["profile.html", "profile"], selector: ".mob-nav-item.account-btn" },
        { match: ["login.html", "login"], selector: ".mob-nav-item.login-btn" },
    ];

    rules.forEach(rule => {
        if (rule.match.includes(page)) {
            const el = nav.querySelector(rule.selector);
            if (el) el.classList.add("active");
        }
    });
}

initComponents();