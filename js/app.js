document.addEventListener("DOMContentLoaded", () => {
    const menuToggle = document.getElementById("menuToggle");
    const sidebar = document.getElementById("siteSidebar");
    const navBackdrop = document.getElementById("navBackdrop");
    const sidebarClose = document.getElementById("sidebarClose");
    const header = document.querySelector(".site-header");
    const pages = Array.from(document.querySelectorAll(".page"));
    const swipePages = ["beranda", "produksi", "pangan", "petani", "peta"];
    const carousel = document.getElementById("metricCarousel");
    const dots = Array.from(document.querySelectorAll("#metricDots button"));
    const fabToggle = document.getElementById("fabToggle");
    const fabMenu = document.getElementById("fabMenu");
    const scrollProgress = document.getElementById("scrollProgress");
    const hero = document.getElementById("homeHeroSlider");
    const heroSlides = hero ? Array.from(hero.querySelectorAll("[data-hero-panel]")) : [];
    const heroSlideButtons = hero ? Array.from(hero.querySelectorAll("[data-hero-slide]")) : [];
    const heroProgress = hero ? hero.querySelector(".hero-progress") : null;
    const intro = document.getElementById("siteIntro");
    const introCanvas = document.getElementById("introGrains");
    const introSkipButton = document.getElementById("skipIntro");
    let activeSlide = 0;
    let heroPointerStart = null;
    let openIntroOverlay = null;

    if (window.lucide) window.lucide.createIcons();

    if (intro) {
        const introContext = introCanvas ? introCanvas.getContext("2d") : null;
        const introBackground = Array.from(document.body.children)
            .filter(element => element !== intro)
            .map(element => ({ element, wasInert: element.inert }));
        let grains = [];
        let animationFrame = 0;
        let introClosed = true;
        let introCloseTimer = 0;
        let reducedMotionTimer = 0;
        let canvasWidth = 0;
        let canvasHeight = 0;

        function storeIntroSeen() {
            try {
                sessionStorage.setItem("jatengDataIntroSeen", "true");
            } catch (error) {
                console.error("Status intro tidak dapat disimpan ke session storage.", error);
            }
        }

        function makeGrains() {
            const count = window.innerWidth < 600 ? 30 : 48;
            return Array.from({ length: count }, () => ({
                x: Math.random() * canvasWidth,
                y: -Math.random() * canvasHeight * .42,
                speed: 105 + Math.random() * 175,
                drift: -11 + Math.random() * 22,
                sway: 5 + Math.random() * 14,
                phase: Math.random() * Math.PI * 2,
                frequency: .6 + Math.random() * 1.2,
                rotation: Math.random() * Math.PI * 2,
                spin: -1.5 + Math.random() * 3,
                length: 10 + Math.random() * 13,
                width: 3 + Math.random() * 4,
                opacity: .48 + Math.random() * .45
            }));
        }

        function resizeIntroCanvas() {
            if (!introCanvas || !introContext) return;
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            canvasWidth = window.innerWidth;
            canvasHeight = window.innerHeight;
            introCanvas.width = Math.round(canvasWidth * ratio);
            introCanvas.height = Math.round(canvasHeight * ratio);
            introContext.setTransform(ratio, 0, 0, ratio, 0, 0);
            grains = makeGrains();
        }

        function drawGrain(grain) {
            if (!introContext) return;
            const halfLength = grain.length / 2;
            introContext.save();
            introContext.translate(grain.x, grain.y);
            introContext.rotate(grain.rotation);
            introContext.globalAlpha = grain.opacity;
            const gold = introContext.createLinearGradient(0, -halfLength, 0, halfLength);
            gold.addColorStop(0, "#f1d27b");
            gold.addColorStop(.55, "#d8ad4c");
            gold.addColorStop(1, "#b88832");
            introContext.fillStyle = gold;
            introContext.beginPath();
            introContext.moveTo(0, -halfLength);
            introContext.bezierCurveTo(
                grain.width * .75, -halfLength * .25,
                grain.width * .75, halfLength * .42,
                0, halfLength
            );
            introContext.bezierCurveTo(
                -grain.width * .75, halfLength * .42,
                -grain.width * .75, -halfLength * .25,
                0, -halfLength
            );
            introContext.fill();
            introContext.strokeStyle = "#f4df9caa";
            introContext.lineWidth = .65;
            introContext.beginPath();
            introContext.moveTo(0, -halfLength * .68);
            introContext.quadraticCurveTo(grain.width * .18, 0, 0, halfLength * .72);
            introContext.stroke();
            introContext.restore();
        }

        function closeIntro() {
            if (introClosed) return;
            introClosed = true;
            storeIntroSeen();
            window.cancelAnimationFrame(animationFrame);
            window.clearTimeout(reducedMotionTimer);
            window.removeEventListener("resize", resizeIntroCanvas);
            document.removeEventListener("keydown", handleIntroKeys, true);
            intro.classList.add("is-leaving");
            intro.setAttribute("aria-hidden", "true");
            document.body.classList.remove("intro-open");
            introCloseTimer = window.setTimeout(() => {
                introCloseTimer = 0;
                intro.hidden = true;
                document.documentElement.classList.remove("intro-pending");
                introBackground.forEach(({ element, wasInert }) => {
                    element.inert = wasInert;
                });
                const brand = document.querySelector(".site-brand");
                if (brand) brand.focus({ preventScroll: true });
            }, 660);
        }

        function startIntroAnimation() {
            if (!introContext) {
                console.error("Canvas intro tidak tersedia; animasi pembuka dilewati.");
                reducedMotionTimer = window.setTimeout(closeIntro, 900);
                return;
            }

            resizeIntroCanvas();
            window.addEventListener("resize", resizeIntroCanvas, { passive: true });
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                reducedMotionTimer = window.setTimeout(closeIntro, 900);
                return;
            }

            const startedAt = performance.now();
            let previousFrame = startedAt;
            const animateGrains = now => {
                const delta = Math.min((now - previousFrame) / 1000, .04);
                previousFrame = now;
                introContext.clearRect(0, 0, canvasWidth, canvasHeight);
                const wind = Math.sin(now * .00045) * 13;
                grains.forEach(grain => {
                    grain.x += (
                        grain.drift +
                        wind +
                        Math.sin(now * .001 * grain.frequency + grain.phase) * grain.sway
                    ) * delta;
                    grain.y += grain.speed * delta;
                    grain.rotation += grain.spin * delta;
                    if (grain.y > canvasHeight + grain.length) {
                        grain.y = -grain.length - Math.random() * canvasHeight * .15;
                        grain.x = Math.random() * canvasWidth;
                    }
                    drawGrain(grain);
                });
                if (now - startedAt >= 3900) closeIntro();
                else animationFrame = window.requestAnimationFrame(animateGrains);
            };
            animationFrame = window.requestAnimationFrame(animateGrains);
        }

        function handleIntroKeys(event) {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopImmediatePropagation();
                closeIntro();
            } else if (event.key === "Tab") {
                event.preventDefault();
                if (introSkipButton) introSkipButton.focus();
            }
        }

        function showIntro() {
            if (!introClosed) return;
            window.clearTimeout(introCloseTimer);
            introCloseTimer = 0;
            introClosed = false;
            intro.hidden = false;
            intro.classList.remove("is-leaving");
            document.documentElement.classList.add("intro-pending");
            intro.setAttribute("aria-hidden", "false");
            document.body.classList.add("intro-open");
            introBackground.forEach(({ element }) => {
                element.inert = true;
            });
            if (introSkipButton) introSkipButton.focus({ preventScroll: true });
            document.addEventListener("keydown", handleIntroKeys, true);
            storeIntroSeen();
            startIntroAnimation();
        }

        if (introSkipButton) introSkipButton.addEventListener("click", closeIntro);
        openIntroOverlay = showIntro;
        if (document.documentElement.classList.contains("intro-pending")) showIntro();
    }

    const heroGrainCanvas = document.getElementById("heroGrains");
    if (hero && heroGrainCanvas && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const landscapeSlide = hero.querySelector(".hero-slide-landscape");
        const context = heroGrainCanvas.getContext("2d");
        if (!context) {
            console.error("Canvas animasi gabah berjatuhan tidak tersedia.");
        } else {
            let grains = [];
            let canvasWidth = 0;
            let canvasHeight = 0;
            let animationFrame = 0;
            let previousFrame = 0;
            let isRunning = false;

            function makeHeroGrains() {
                const count = window.innerWidth < 600 ? 12 : 20;
                return Array.from({ length: count }, () => ({
                    x: Math.random() * canvasWidth,
                    y: Math.random() * canvasHeight,
                    speed: 38 + Math.random() * 54,
                    drift: -7 + Math.random() * 14,
                    sway: 3 + Math.random() * 8,
                    phase: Math.random() * Math.PI * 2,
                    frequency: .6 + Math.random() * 1.2,
                    rotation: Math.random() * Math.PI * 2,
                    spin: -1.2 + Math.random() * 2.4,
                    length: 8 + Math.random() * 8,
                    width: 2.5 + Math.random() * 3,
                    opacity: .38 + Math.random() * .42
                }));
            }

            function resizeHeroCanvas() {
                const bounds = hero.getBoundingClientRect();
                const ratio = Math.min(window.devicePixelRatio || 1, 2);
                canvasWidth = Math.max(1, bounds.width);
                canvasHeight = Math.max(1, bounds.height);
                heroGrainCanvas.width = Math.round(canvasWidth * ratio);
                heroGrainCanvas.height = Math.round(canvasHeight * ratio);
                context.setTransform(ratio, 0, 0, ratio, 0, 0);
                grains = makeHeroGrains();
            }

            function drawHeroGrain(grain) {
                const halfLength = grain.length / 2;
                context.save();
                context.translate(grain.x, grain.y);
                context.rotate(grain.rotation);
                context.globalAlpha = grain.opacity;
                const gold = context.createLinearGradient(0, -halfLength, 0, halfLength);
                gold.addColorStop(0, "#f1d27b");
                gold.addColorStop(.55, "#d8ad4c");
                gold.addColorStop(1, "#b88832");
                context.fillStyle = gold;
                context.beginPath();
                context.moveTo(0, -halfLength);
                context.bezierCurveTo(
                    grain.width * .75, -halfLength * .25,
                    grain.width * .75, halfLength * .42,
                    0, halfLength
                );
                context.bezierCurveTo(
                    -grain.width * .75, halfLength * .42,
                    -grain.width * .75, -halfLength * .25,
                    0, -halfLength
                );
                context.fill();
                context.strokeStyle = "#f4df9caa";
                context.lineWidth = .55;
                context.beginPath();
                context.moveTo(0, -halfLength * .68);
                context.quadraticCurveTo(grain.width * .18, 0, 0, halfLength * .72);
                context.stroke();
                context.restore();
            }

            function animateHeroGrains(now) {
                if (!isRunning) return;
                const delta = Math.min((now - previousFrame) / 1000, .04);
                previousFrame = now;
                context.clearRect(0, 0, canvasWidth, canvasHeight);
                const wind = Math.sin(now * .00045) * 8;
                grains.forEach(grain => {
                    grain.x += (
                        grain.drift +
                        wind +
                        Math.sin(now * .001 * grain.frequency + grain.phase) * grain.sway
                    ) * delta;
                    grain.y += grain.speed * delta;
                    grain.rotation += grain.spin * delta;
                    if (grain.y > canvasHeight + grain.length) {
                        grain.y = -grain.length;
                        grain.x = Math.random() * canvasWidth;
                    }
                    if (grain.x < -grain.length) grain.x = canvasWidth + grain.length;
                    if (grain.x > canvasWidth + grain.length) grain.x = -grain.length;
                    drawHeroGrain(grain);
                });
                animationFrame = window.requestAnimationFrame(animateHeroGrains);
            }

            function stopHeroGrains() {
                if (!isRunning) return;
                isRunning = false;
                window.cancelAnimationFrame(animationFrame);
                context.clearRect(0, 0, canvasWidth, canvasHeight);
            }

            function syncHeroGrains() {
                const page = hero.closest(".page");
                const bounds = hero.getBoundingClientRect();
                const shouldRun = !document.hidden &&
                    page && page.classList.contains("active") &&
                    landscapeSlide && landscapeSlide.classList.contains("is-active") &&
                    bounds.bottom > 0 && bounds.top < window.innerHeight;
                if (shouldRun && !isRunning) {
                    resizeHeroCanvas();
                    isRunning = true;
                    previousFrame = performance.now();
                    animationFrame = window.requestAnimationFrame(animateHeroGrains);
                } else if (!shouldRun) {
                    stopHeroGrains();
                }
            }

            resizeHeroCanvas();
            window.addEventListener("resize", () => {
                resizeHeroCanvas();
                syncHeroGrains();
            }, { passive: true });
            document.addEventListener("visibilitychange", syncHeroGrains);
            if ("IntersectionObserver" in window) {
                const heroObserver = new IntersectionObserver(syncHeroGrains, { threshold: 0 });
                heroObserver.observe(landscapeSlide);
            } else {
                window.addEventListener("scroll", syncHeroGrains, { passive: true });
                syncHeroGrains();
            }
        }
    }

    document.addEventListener("pointerdown", event => {
        const control = event.target.closest("button, .nav-link");
        if (!control || control.disabled || control.closest(".leaflet-control")) return;
        const bounds = control.getBoundingClientRect();
        const position = window.getComputedStyle(control).position;
        control.style.setProperty("--ripple-position", position === "static" ? "relative" : position);
        control.style.setProperty("--ripple-x", `${event.clientX - bounds.left}px`);
        control.style.setProperty("--ripple-y", `${event.clientY - bounds.top}px`);
        control.classList.remove("is-rippling");
        void control.offsetWidth;
        control.classList.add("is-rippling");
        window.setTimeout(() => {
            control.classList.remove("is-rippling");
            control.style.removeProperty("--ripple-position");
        }, 480);
    }, { passive: true });

    const revealTargets = document.querySelectorAll(
        ".explore-section, .explore-item, .home-map-section, .home-findings, .story-finding, .page-banner, " +
        ".analysis-section, .page-content > .map-legend, .page-content > .map, " +
        ".download-list, .metric-card"
    );
    revealTargets.forEach(element => element.classList.add("reveal-on-scroll"));
    document.querySelectorAll(".story-finding, .metric-card").forEach((element, index) => {
        element.style.setProperty("--reveal-delay", `${(index % 3) * 70}ms`);
    });
    const revealObserver = "IntersectionObserver" in window
        ? new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add("is-revealed");
                revealObserver.unobserve(entry.target);
            });
        }, { threshold: 0.1, rootMargin: "0px 0px -24px 0px" })
        : null;
    if (revealObserver) {
        revealTargets.forEach(element => revealObserver.observe(element));
    } else {
        revealTargets.forEach(element => element.classList.add("is-revealed"));
    }

    function syncHeaderHeroState() {
        const currentPage = document.querySelector(".page.active");
        const isFirstHomeSlide = Boolean(
            hero &&
            currentPage &&
            currentPage.id === "beranda" &&
            activeSlide === 0 &&
            window.scrollY < 36
        );
        const siteHeader = document.querySelector(".site-header");
        if (siteHeader) siteHeader.classList.toggle("is-hero-overlay", isFirstHomeSlide);
    }

    function showHeroSlide(index) {
        if (!heroSlides.length) return;
        const nextIndex = (index + heroSlides.length) % heroSlides.length;
        activeSlide = nextIndex;
        heroSlides.forEach((slide, slideIndex) => {
            const isActive = slideIndex === nextIndex;
            slide.classList.toggle("is-active", isActive);
            slide.setAttribute("aria-hidden", String(!isActive));
            slide.inert = !isActive;
        });
        heroSlideButtons.forEach((button, buttonIndex) => {
            const isActive = buttonIndex === nextIndex;
            button.classList.toggle("is-active", isActive);
            if (isActive) button.setAttribute("aria-current", "true");
            else button.removeAttribute("aria-current");
        });
        if (heroProgress) {
            heroProgress.setAttribute("aria-valuenow", String(nextIndex + 1));
            heroProgress.style.setProperty("--hero-progress", `${((nextIndex + 1) / heroSlides.length) * 100}%`);
        }
        hero.classList.toggle("is-slide-two", nextIndex === 1);
        hero.style.setProperty("--hero-progress", `${((nextIndex + 1) / heroSlides.length) * 100}%`);
        const previousButton = hero.querySelector('[data-hero-direction="-1"]');
        if (previousButton) {
            previousButton.setAttribute(
                "aria-label",
                nextIndex === 0 ? "Kembali ke intro" : "Slide sebelumnya"
            );
        }
        syncHeaderHeroState();
    }

    function moveHeroSlide(direction) {
        if (direction < 0 && activeSlide === 0 && openIntroOverlay) {
            openIntroOverlay();
            return;
        }
        showHeroSlide(activeSlide + direction);
    }

    if (heroSlides.length > 1) {
        heroSlideButtons.forEach(button => {
            button.addEventListener("click", () => showHeroSlide(Number(button.dataset.heroSlide)));
        });
        hero.querySelectorAll("[data-hero-direction]").forEach(button => {
            button.addEventListener("click", () => {
                moveHeroSlide(Number(button.dataset.heroDirection));
            });
        });
        hero.addEventListener("pointerdown", event => {
            if (event.target.closest("button, a, input, select, textarea")) return;
            if (event.pointerType === "mouse" && event.button !== 0) return;
            heroPointerStart = { x: event.clientX, y: event.clientY };
        });
        document.addEventListener("pointerup", event => {
            if (!heroPointerStart) return;
            const deltaX = event.clientX - heroPointerStart.x;
            const deltaY = event.clientY - heroPointerStart.y;
            heroPointerStart = null;
            if (Math.abs(deltaX) < 55 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
            moveHeroSlide(deltaX < 0 ? 1 : -1);
        });
        hero.addEventListener("pointercancel", () => {
            heroPointerStart = null;
        });
    }
    if (heroSlides.length) showHeroSlide(0);

    function setSidebarOpen(isOpen) {
        if (!menuToggle || !sidebar) return;
        const wasOpen = sidebar.classList.contains("is-open");
        menuToggle.setAttribute("aria-expanded", String(isOpen));
        menuToggle.setAttribute(
            "aria-label",
            isOpen ? "Tutup navigasi" : "Buka navigasi"
        );
        sidebar.classList.toggle("is-open", isOpen);
        sidebar.setAttribute("aria-hidden", String(!isOpen));
        if (navBackdrop) navBackdrop.classList.toggle("is-open", isOpen);
        document.body.classList.toggle("sidebar-open", isOpen);
        if (isOpen && sidebarClose) sidebarClose.focus({ preventScroll: true });
        if (!isOpen && wasOpen && document.activeElement !== menuToggle) {
            menuToggle.focus({ preventScroll: true });
        }
    }

    function closeFab() {
        if (!fabToggle || !fabMenu) return;
        fabMenu.hidden = true;
        fabToggle.setAttribute("aria-expanded", "false");
        fabToggle.setAttribute("aria-label", "Buka filter topik dan unduhan");
        fabToggle.classList.remove("is-open");
    }

    function showPage(pageName) {
        const target = document.getElementById(pageName);
        if (!target || !target.classList.contains("page")) {
            console.error("Halaman tidak ditemukan:", pageName);
            return;
        }

        const current = document.querySelector(".page.active");
        const currentIndex = swipePages.indexOf(current ? current.id : "");
        const targetIndex = swipePages.indexOf(pageName);
        const direction = currentIndex < 0 || targetIndex >= currentIndex
            ? "from-right"
            : "from-left";

        pages.forEach(page => {
            page.classList.remove("active", "page-from-left", "page-from-right");
            if (page === target) {
                page.classList.add("active", `page-${direction}`);
            }
        });
        document.querySelectorAll(".nav-link[data-page]").forEach(link => {
            const isCurrent = link.dataset.page === pageName;
            link.classList.toggle("active", isCurrent);
            if (isCurrent) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
        setSidebarOpen(false);
        closeFab();
        syncHeaderHeroState();
        window.scrollTo({ top: 0, behavior: "smooth" });

        if (window.jatengMaps && typeof window.jatengMaps.resize === "function") {
            window.setTimeout(() => window.jatengMaps.resize(), 280);
        }
        if (window.jatengCharts && typeof window.jatengCharts.resize === "function") {
            window.setTimeout(() => window.jatengCharts.resize(), 280);
        }
    }

    document.querySelectorAll(
        ".nav-link[data-page], .site-brand[data-page], .fab-menu [data-page], .explore-item[data-page]"
    )
        .forEach(link => {
            link.addEventListener("click", event => {
                event.preventDefault();
                showPage(link.dataset.page);
            });
        });

    document.querySelectorAll("[data-go]").forEach(control => {
        control.addEventListener("click", () => showPage(control.dataset.go));
    });

    if (menuToggle) {
        menuToggle.addEventListener("click", () => {
            setSidebarOpen(menuToggle.getAttribute("aria-expanded") !== "true");
        });
    }
    if (sidebarClose) sidebarClose.addEventListener("click", () => setSidebarOpen(false));
    if (navBackdrop) navBackdrop.addEventListener("click", () => setSidebarOpen(false));

    if (fabToggle && fabMenu) {
        fabToggle.addEventListener("click", () => {
            const isOpen = fabToggle.getAttribute("aria-expanded") !== "true";
            fabMenu.hidden = !isOpen;
            fabToggle.setAttribute("aria-expanded", String(isOpen));
            fabToggle.setAttribute(
                "aria-label",
                isOpen ? "Tutup filter topik dan unduhan" : "Buka filter topik dan unduhan"
            );
            fabToggle.classList.toggle("is-open", isOpen);
        });
        document.addEventListener("click", event => {
            if (!event.target.closest(".fab-wrap")) closeFab();
        });
    }

    document.addEventListener("keydown", event => {
        if (
            heroSlides.length > 1 &&
            document.querySelector(".page.active") &&
            document.querySelector(".page.active").id === "beranda" &&
            !(sidebar && sidebar.classList.contains("is-open")) &&
            !event.target.closest("input, select, textarea, [contenteditable='true']")
        ) {
            if (event.key === "ArrowRight") {
                event.preventDefault();
                moveHeroSlide(1);
            } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveHeroSlide(-1);
            }
        }
        if (event.key === "Escape") {
            setSidebarOpen(false);
            closeFab();
            if (window.jatengMaps && typeof window.jatengMaps.closeSheet === "function") {
                window.jatengMaps.closeSheet();
            }
        }
    });

    const activePage = document.querySelector(".page.active") || pages[0];
    if (activePage) {
        activePage.classList.add("active");
        document.querySelectorAll(".nav-link[data-page]").forEach(link => {
            const isCurrent = link.dataset.page === activePage.id;
            link.classList.toggle("active", isCurrent);
            if (isCurrent) link.setAttribute("aria-current", "page");
            else link.removeAttribute("aria-current");
        });
    }

    let compactFrame = 0;
    window.addEventListener("scroll", () => {
        if (compactFrame) return;
        compactFrame = window.requestAnimationFrame(() => {
            if (header) header.classList.toggle("is-compact", window.scrollY > 24);
            if (scrollProgress) {
                const scrollable = document.documentElement.scrollHeight - window.innerHeight;
                const progress = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
                scrollProgress.style.setProperty("--scroll-progress", `${progress}%`);
            }
            if (hero) {
                const parallaxLimit = window.innerWidth > 900 ? 13 : 6;
                const parallaxRate = window.innerWidth > 900 ? 0.035 : 0.018;
                const offset = Math.max(
                    -parallaxLimit,
                    Math.min(parallaxLimit, (window.scrollY - hero.offsetTop) * parallaxRate)
                );
                hero.style.setProperty("--hero-scroll-parallax", `${offset}px`);
            }
            syncHeaderHeroState();
            compactFrame = 0;
        });
    }, { passive: true });

    function updateMetricDots() {
        if (!carousel || !dots.length) return;
        const cards = Array.from(carousel.querySelectorAll(".metric-card"));
        const center = carousel.scrollLeft + carousel.clientWidth / 2;
        const nearest = cards.reduce((bestIndex, card, index) => {
            const cardCenter = card.offsetLeft + card.offsetWidth / 2;
            const best = cards[bestIndex];
            const bestCenter = best.offsetLeft + best.offsetWidth / 2;
            return Math.abs(cardCenter - center) < Math.abs(bestCenter - center)
                ? index
                : bestIndex;
        }, 0);
        dots.forEach((dot, index) => {
            dot.classList.toggle("active", index === nearest);
            if (index === nearest) dot.setAttribute("aria-current", "true");
            else dot.removeAttribute("aria-current");
        });
    }

    if (carousel) {
        carousel.addEventListener("scroll", updateMetricDots, { passive: true });
        dots.forEach(dot => {
            dot.addEventListener("click", () => {
                const card = carousel.querySelectorAll(".metric-card")[Number(dot.dataset.slide)];
                if (card) carousel.scrollTo({ left: card.offsetLeft, behavior: "smooth" });
            });
        });
        window.addEventListener("resize", updateMetricDots);
    }

    const main = document.getElementById("mainContent");
    if (main) {
        let startX = 0;
        let startY = 0;
        let touchAllowed = false;
        main.addEventListener("touchstart", event => {
            const touch = event.changedTouches[0];
            startX = touch.clientX;
            startY = touch.clientY;
            touchAllowed = !event.target.closest(
                ".home-hero-slider, .leaflet-container, .map, .chart-frame, canvas, .metric-carousel, .metric-dots, " +
                ".map-sheet, button, a, input, select, textarea, [role='application']"
            );
        }, { passive: true });
        main.addEventListener("touchend", event => {
            if (!touchAllowed) return;
            const touch = event.changedTouches[0];
            const deltaX = touch.clientX - startX;
            const deltaY = touch.clientY - startY;
            if (Math.abs(deltaX) < 70 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;

            const current = document.querySelector(".page.active");
            const currentIndex = swipePages.indexOf(current ? current.id : "");
            if (currentIndex < 0) return;
            const nextIndex = deltaX < 0 ? currentIndex + 1 : currentIndex - 1;
            if (nextIndex >= 0 && nextIndex < swipePages.length) {
                showPage(swipePages[nextIndex]);
            }
        }, { passive: true });

        const refreshIndicator = document.getElementById("refreshIndicator");
        let pullStartY = 0;
        let pullStartX = 0;
        let pullAllowed = false;
        main.addEventListener("touchstart", event => {
            const touch = event.changedTouches[0];
            pullStartY = touch.clientY;
            pullStartX = touch.clientX;
            pullAllowed = window.matchMedia("(max-width: 900px)").matches &&
                window.scrollY <= 2 && !event.target.closest(
                ".leaflet-container, .map, .chart-frame, canvas, .metric-carousel, .metric-dots, " +
                ".map-sheet, button, a, input, select, textarea"
            );
        }, { passive: true });
        main.addEventListener("touchend", async event => {
            if (!pullAllowed || window.scrollY > 2 || !window.jatengData) return;
            const touch = event.changedTouches[0];
            const deltaY = touch.clientY - pullStartY;
            const deltaX = touch.clientX - pullStartX;
            if (deltaY < 75 || Math.abs(deltaX) > Math.abs(deltaY)) return;
            if (refreshIndicator) refreshIndicator.classList.add("is-visible");
            try {
                const errors = await window.jatengData.reload();
                const message = document.getElementById("refreshMessage");
                if (message) {
                    message.textContent = errors && errors.length
                        ? "Data diperbarui dengan beberapa kendala"
                        : "Data berhasil diperbarui";
                }
            } catch (error) {
                console.error("Gagal memuat ulang data:", error);
                const message = document.getElementById("refreshMessage");
                if (message) message.textContent = "Pembaruan data gagal";
            } finally {
                if (refreshIndicator) {
                    window.setTimeout(() => {
                        refreshIndicator.classList.remove("is-visible");
                        const message = document.getElementById("refreshMessage");
                        if (message) message.textContent = "Memuat ulang data...";
                    }, 1400);
                }
            }
        }, { passive: true });
    }

    console.log("JATENG DATA berhasil diinisialisasi.");
});
