(function () {
    const boundaryUrl = "https://raw.githubusercontent.com/dmxsan/indonesia-admin-boundaries/488f43ec5084990992b717e70ed90decb379ed52/processed-data/high-detail/02-provinces/with-districts/Jawa_Tengah.geojson";
    const mapElements = ["homeMap", "fullMap"]
        .map(id => document.getElementById(id))
        .filter(Boolean);
    const maps = [];
    const regionLayers = new Map();
    const recordsByName = new Map();
    const numberFormat = new Intl.NumberFormat("id-ID");
    const sheet = document.getElementById("mapSheet");
    const sheetBackdrop = document.getElementById("sheetBackdrop");
    const sheetTitle = document.getElementById("mapSheetTitle");
    const sheetDetails = document.getElementById("mapSheetDetails");
    let currentThresholds = null;
    let currentMetric = "production";
    let selectedRegionKey = "";
    let returnFocusTarget = null;
    let boundaries;

    function setMapStatus(message) {
        document.querySelectorAll(".map-boundary-status").forEach(element => {
            element.textContent = message;
        });
    }

    function normalizeName(name) {
        return String(name)
            .replace(/^(kabupaten|kab\.?|kota)\s+/i, "")
            .trim()
            .toLowerCase();
    }

    function formatRegionLabel(name) {
        const isCity = /^kota\s+/i.test(name);
        const region = String(name).replace(/^(kabupaten|kab\.?|kota)\s+/i, "").trim();
        return `${isCity ? "KOTA" : "KABUPATEN"} ${region}`.toLocaleUpperCase("id-ID");
    }

    function updateHoverLabel(entry, name, point) {
        const label = entry.hoverLabel;
        if (!point) return;

        label.textContent = formatRegionLabel(name);
        label.classList.add("is-visible");
        label.setAttribute("aria-hidden", "false");

        const mapSize = entry.map.getSize();
        const labelWidth = label.offsetWidth;
        const labelHeight = label.offsetHeight;
        const halfWidth = labelWidth / 2;
        const x = Math.max(halfWidth + 8, Math.min(point.x, mapSize.x - halfWidth - 8));
        const placeBelow = point.y < labelHeight + 16;
        const y = placeBelow
            ? Math.min(mapSize.y - labelHeight - 8, point.y + 12)
            : point.y - 10;

        label.classList.toggle("is-below", placeBelow);
        label.style.left = `${x}px`;
        label.style.top = `${y}px`;
    }

    function hideHoverLabel(entry) {
        entry.hoverLabel.classList.remove("is-visible", "is-below");
        entry.hoverLabel.setAttribute("aria-hidden", "true");
    }

    function closeSheet() {
        if (!sheet) return;
        sheet.classList.remove("is-open");
        sheet.setAttribute("aria-hidden", "true");
        sheet.style.transform = "";
        sheet.style.transition = "";
        if (sheetBackdrop) sheetBackdrop.classList.remove("is-open");
        document.body.classList.remove("map-sheet-open");
        if (returnFocusTarget && typeof returnFocusTarget.focus === "function") {
            returnFocusTarget.focus();
        }
        returnFocusTarget = null;
    }

    function openSheet(regionName, record) {
        if (!sheet || !sheetTitle || !sheetDetails) return;
        returnFocusTarget = document.activeElement;
        sheetTitle.textContent = regionName;
        sheetDetails.replaceChildren();

        if (!record) {
            const note = document.createElement("p");
            note.className = "sheet-empty";
            note.textContent = "Data produksi untuk wilayah ini belum tersedia.";
            sheetDetails.appendChild(note);
        } else {
            const values = [
                ["Produksi", `${numberFormat.format(record.production)} ton GKG`],
                ["Luas panen", `${numberFormat.format(record.harvest)} ha`],
                ["Produktivitas", record.productivity === null
                    ? "Tidak tersedia"
                    : `${numberFormat.format(record.productivity)} ku/ha`]
            ];
            const grid = document.createElement("dl");
            grid.className = "sheet-stats";
            values.forEach(([label, value]) => {
                const item = document.createElement("div");
                const term = document.createElement("dt");
                const detail = document.createElement("dd");
                term.textContent = label;
                detail.textContent = value;
                item.append(term, detail);
                grid.appendChild(item);
            });
            sheetDetails.appendChild(grid);
            const source = document.createElement("p");
            source.className = "sheet-source";
            source.textContent = "Periode: 2025 · Sumber indikator: BPS Provinsi Jawa Tengah";
            sheetDetails.appendChild(source);
        }

        sheet.classList.add("is-open");
        sheet.setAttribute("aria-hidden", "false");
        if (sheetBackdrop) sheetBackdrop.classList.add("is-open");
        document.body.classList.add("map-sheet-open");
        const closeButton = document.getElementById("closeMapSheet");
        if (closeButton) closeButton.focus({ preventScroll: true });
    }

    function regionStyle(key, highlighted) {
        const record = recordsByName.get(key);
        const selected = key === selectedRegionKey;
        const faded = Boolean(selectedRegionKey && !selected);
        const value = record ? record[currentMetric] : null;
        let fillColor = "#b8b2bc";
        if (Number.isFinite(value)) {
            if (!currentThresholds || value >= currentThresholds.high) fillColor = "#2e8b57";
            else if (value >= currentThresholds.low) fillColor = "#f2b705";
            else fillColor = "#c7463d";
        }
        return {
            color: selected || highlighted ? "#f2b705" : "#fbf9f4",
            weight: selected ? 2.7 : highlighted ? 2 : .8,
            opacity: faded ? .45 : .95,
            fillColor,
            fillOpacity: faded ? .18 : .74
        };
    }

    function fitBoundaries(entry) {
        if (!entry.boundaries) return false;
        const size = entry.map.getSize();
        const bounds = entry.boundaries.getBounds();
        if (!size.x || !size.y || !bounds.isValid()) {
            entry.fitted = false;
            return false;
        }
        entry.map.fitBounds(bounds, { padding: [14, 14] });
        entry.fitted = true;
        return true;
    }

    function addBoundaries(entry, featureCollection) {
        const layer = L.geoJSON(featureCollection, {
            style: feature => regionStyle(
                normalizeName(feature.properties.WADMKK),
                false
            ),
            onEachFeature(feature, featureLayer) {
                const name = feature.properties.WADMKK;
                const key = normalizeName(name);
                if (!regionLayers.has(key)) regionLayers.set(key, []);
                regionLayers.get(key).push(featureLayer);
                featureLayer.on("mouseover", event => {
                    featureLayer.setStyle(regionStyle(key, true));
                    featureLayer.bringToFront();
                    updateHoverLabel(entry, name, event.containerPoint);
                });
                featureLayer.on("mousemove", event => {
                    updateHoverLabel(entry, name, event.containerPoint);
                });
                featureLayer.on("mouseout", () => {
                    featureLayer.setStyle(regionStyle(key, false));
                    hideHoverLabel(entry);
                });
                featureLayer.on("click", () => {
                    openSheet(name, recordsByName.get(key));
                });
            }
        }).addTo(entry.map);
        entry.boundaries = layer;
        fitBoundaries(entry);
    }

    function createMap(element) {
        const map = L.map(element, { scrollWheelZoom: true });
        map.setView([-7.2, 110], 7);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 18
        }).addTo(map);
        const entry = { map, boundaries: null, fitted: false, resizeObserver: null };
        const hoverLabel = document.createElement("div");
        hoverLabel.className = "map-hover-label";
        hoverLabel.setAttribute("role", "tooltip");
        hoverLabel.setAttribute("aria-hidden", "true");
        map.getContainer().appendChild(hoverLabel);
        entry.hoverLabel = hoverLabel;
        maps.push(entry);
        if ("ResizeObserver" in window) {
            entry.resizeObserver = new ResizeObserver(() => {
                const container = map.getContainer();
                if (!container.clientWidth || !container.clientHeight) return;
                map.invalidateSize({ pan: false });
                if (entry.fitted || !entry.boundaries) return;
                window.requestAnimationFrame(() => {
                    map.invalidateSize({ pan: false });
                    fitBoundaries(entry);
                });
            });
            entry.resizeObserver.observe(element);
        }
        if (boundaries) addBoundaries(entry, boundaries);
    }

    mapElements.forEach(element => {
        element.classList.add("is-loading");
        if (window.L) createMap(element);
    });

    if (!window.L) {
        const error = new Error("Leaflet gagal dimuat.");
        setMapStatus(`${error.message} Peta wilayah tidak tersedia.`);
        console.error(error.message);
    } else {
        fetch(boundaryUrl)
            .then(response => {
                if (!response.ok) {
                    throw new Error(`Batas wilayah tidak dapat dimuat (HTTP ${response.status}).`);
                }
                return response.json();
            })
            .then(data => {
                const features = Array.isArray(data.features)
                    ? data.features.filter(feature =>
                        feature.properties &&
                        feature.properties.WADMPR === "Jawa Tengah" &&
                        feature.properties.WADMKK &&
                        feature.geometry
                    )
                    : [];
                if (features.length !== 35) {
                    throw new Error(`GeoJSON memuat ${features.length} wilayah Jawa Tengah; 35 wilayah diperlukan.`);
                }
                boundaries = { type: "FeatureCollection", features };
                maps.forEach(entry => addBoundaries(entry, boundaries));
                mapElements.forEach(element => element.classList.remove("is-loading"));
                setMapStatus("Batas 35 kabupaten/kota dimuat · BIG 2026 Semester 1 · data indikatif.");
                if (window.jatengMaps) window.jatengMaps.resize();
            })
            .catch(error => {
                mapElements.forEach(element => element.classList.remove("is-loading"));
                setMapStatus(`Peta batas wilayah gagal dimuat: ${error.message}`);
                console.error("Gagal memuat geometri batas Jawa Tengah:", error);
            });
    }

    const closeButton = document.getElementById("closeMapSheet");
    if (closeButton) closeButton.addEventListener("click", closeSheet);
    if (sheetBackdrop) sheetBackdrop.addEventListener("click", closeSheet);

    if (sheet) {
        let touchStartY = 0;
        let isDragging = false;
        sheet.addEventListener("touchstart", event => {
            touchStartY = event.changedTouches[0].clientY;
            isDragging = window.matchMedia("(max-width: 900px)").matches && sheet.scrollTop === 0;
            if (isDragging) sheet.style.transition = "none";
        }, { passive: true });
        sheet.addEventListener("touchmove", event => {
            if (!isDragging) return;
            const distance = Math.max(0, event.changedTouches[0].clientY - touchStartY);
            if (distance > 0) {
                sheet.style.transform = `translateY(${distance}px)`;
                event.preventDefault();
            }
        }, { passive: false });
        sheet.addEventListener("touchend", event => {
            const distance = event.changedTouches[0].clientY - touchStartY;
            if (!isDragging) return;
            if (distance > 90) closeSheet();
            else {
                sheet.style.transition = "";
                sheet.style.transform = "";
            }
            isDragging = false;
        }, { passive: true });
    }

    window.jatengMaps = {
        updateProduction(records, selectedRegion, metric) {
            const validRecords = records.filter(record =>
                record.name && Number.isFinite(record.production)
            );
            currentMetric = ["production", "harvest", "productivity"].includes(metric)
                ? metric
                : "production";
            const sorted = validRecords
                .map(record => record[currentMetric])
                .filter(Number.isFinite)
                .sort((a, b) => a - b);
            const low = sorted[Math.floor(sorted.length / 3)];
            const high = sorted[Math.floor(sorted.length * 2 / 3)];
            currentThresholds = sorted.length ? { low, high } : null;
            selectedRegionKey = selectedRegion ? normalizeName(selectedRegion) : "";

            recordsByName.clear();
            validRecords.forEach(record => {
                recordsByName.set(normalizeName(record.name), record);
            });
            regionLayers.forEach((layers, key) => {
                layers.forEach(layer => layer.setStyle(regionStyle(key, false)));
                if (key === selectedRegionKey) {
                    layers.forEach(layer => layer.bringToFront());
                }
            });
        },

        closeSheet,

        resize() {
            maps.forEach(entry => {
                entry.map.invalidateSize();
                if (!entry.fitted) fitBoundaries(entry);
            });
        }
    };
})();
