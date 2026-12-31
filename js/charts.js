document.addEventListener("DOMContentLoaded", () => {
    const monthNames = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    const colors = {
        green: "#2E8B57",
        orange: "#E8743B",
        blue: "#2F6DB5",
        purple: "#7A4FA3",
        gold: "#F2B705",
        text: "#18221c",
        muted: "#46564b",
        line: "#d9dfd8"
    };
    if (window.Chart) {
        Chart.defaults.font.family = '"Times New Roman", Times, serif';
        Chart.defaults.font.size = 14;
        Chart.defaults.font.weight = 700;
        Chart.defaults.color = colors.muted;
    }
    const integerFormat = new Intl.NumberFormat("id-ID", {
        maximumFractionDigits: 0
    });
    const decimalFormat = new Intl.NumberFormat("id-ID", {
        maximumFractionDigits: 2
    });
    const percentFormat = new Intl.NumberFormat("id-ID", {
        maximumFractionDigits: 1
    });
    const chartInstances = [];
    let chartObserver;
    let isLoading = false;
    let productionRecords = [];
    let productionSummary = "";
    let productionChart = null;
    let relationshipChart = null;
    const regionFilter = document.getElementById("regionFilter");
    const mapMetricFilters = [
        document.getElementById("mapMetricFilter"),
        document.getElementById("mapMetricFilterFull")
    ].filter(Boolean);
    const priceCityFilter = document.getElementById("priceCityFilter");
    const priceQualityFilter = document.getElementById("priceQualityFilter");
    const ntpSeriesFilter = document.getElementById("ntpSeriesFilter");
    let priceObservations = [];
    let priceChart = null;
    let ntpMonthly = [];
    let ntpChart = null;
    const countObserver = "IntersectionObserver" in window
        ? new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                animateMetric(entry.target);
                countObserver.unobserve(entry.target);
            });
        }, { threshold: 0.35 })
        : null;

    const dataFiles = {
        production: "Luas Panen, Produktivitas, dan Produksi Padi Menurut Kabupaten_Kota di Provinsi Jawa Tengah, 2025.csv",
        price: "Perkembangan Mingguan Harga Eceran Beras di Sembilan Kabupaten_Kota IHK Provinsi Jawa Tengah, 2025.csv",
        ntp: "Nilai Tukar Petani (NTP) di Provinsi Jawa Tengah, 2025.csv"
    };

    async function fetchCsv(filename) {
        const response = await fetch(`data/${encodeURIComponent(filename)}`);
        if (!response.ok) {
            throw new Error(`Tidak dapat memuat ${filename} (HTTP ${response.status}).`);
        }
        return response.text();
    }

    function parseCsv(csv, options) {
        if (!window.Papa) throw new Error("Pustaka PapaParse tidak tersedia.");
        const result = Papa.parse(csv, options);
        const quoteError = result.errors.find(error => error.type === "Quotes");
        if (quoteError) throw new Error(`CSV tidak valid: ${quoteError.message}`);
        return result.data;
    }

    function numericValue(value) {
        const text = String(value ?? "").trim();
        if (!text || text === "-") return null;
        const number = Number(text.replace(",", "."));
        return Number.isFinite(number) ? number : null;
    }

    function setText(id, text) {
        const element = document.getElementById(id);
        if (element) element.textContent = text;
    }

    function selectedMapMetric() {
        return mapMetricFilters.length ? mapMetricFilters[0].value : "production";
    }

    function syncMapMetric(value) {
        mapMetricFilters.forEach(filter => {
            filter.value = value;
        });
        if (window.jatengMaps && productionRecords.length) {
            window.jatengMaps.updateProduction(
                productionRecords,
                regionFilter ? regionFilter.value : "",
                value
            );
        }
    }

    function animateMetric(element) {
        const target = Number(element.dataset.countTarget);
        const decimals = Number(element.dataset.countDecimals || 0);
        if (!Number.isFinite(target)) return;
        const format = new Intl.NumberFormat("id-ID", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
        if (element.dataset.counted === "true" ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            element.textContent = format.format(target);
            element.dataset.counted = "true";
            return;
        }

        element.dataset.counted = "true";
        const start = performance.now();
        const duration = 900;
        function frame(now) {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            element.textContent = format.format(target * eased);
            if (progress < 1) window.requestAnimationFrame(frame);
        }
        window.requestAnimationFrame(frame);
    }

    function setMetric(id, value, decimals) {
        const element = document.getElementById(id);
        if (!element || !Number.isFinite(value)) return;
        element.dataset.countTarget = String(value);
        element.dataset.countDecimals = String(decimals);
        const card = element.closest(".metric-card");
        if (card) card.classList.remove("is-loading");
        if (element.dataset.counted === "true") {
            animateMetric(element);
        } else if (countObserver) {
            countObserver.observe(element);
        } else {
            animateMetric(element);
        }
    }

    function populateRegionFilter(records) {
        if (!regionFilter) return;
        const previous = regionFilter.value;
        regionFilter.replaceChildren(new Option("Semua wilayah", ""));
        [...records]
            .sort((a, b) => a.name.localeCompare(b.name, "id"))
            .forEach(record => regionFilter.add(new Option(record.name, record.name)));
        regionFilter.value = records.some(record => record.name === previous) ? previous : "";
    }

    function applyProductionFilter() {
        if (!productionRecords.length) return;
        const selected = regionFilter ? regionFilter.value : "";
        const visibleRecords = selected
            ? productionRecords.filter(record => record.name === selected)
            : productionRecords;
        const ranked = [...visibleRecords].sort((a, b) => b.production - a.production);

        if (productionChart) {
            productionChart.data.labels = ranked.map(record => record.name);
            productionChart.data.datasets[0].data = ranked.map(record => record.production);
            productionChart.update();
        }
        if (relationshipChart) {
            relationshipChart.data.datasets[0].data = visibleRecords.map(record => ({
                x: record.harvest,
                y: record.production,
                name: record.name
            }));
            relationshipChart.update();
        }
        setText(
            "productionFilterStatus",
            selected
                ? `Menampilkan ${selected} · 2025`
                : `Menampilkan seluruh ${productionRecords.length} kabupaten/kota · 2025`
        );
        setText(
            "productionInsight",
            selected && visibleRecords[0]
                ? `${selected} mencatat produksi ${integerFormat.format(visibleRecords[0].production)} ton GKG ` +
                    `dengan luas panen ${integerFormat.format(visibleRecords[0].harvest)} ha pada 2025.`
                : productionSummary
        );
        setText(
            "relationshipInsight",
            selected
                ? `Titik menampilkan luas panen dan produksi padi ${selected} pada 2025; grafik tidak menyiratkan sebab-akibat.`
                : `Setiap titik membandingkan luas panen (ha) dengan produksi (ton GKG) untuk satu kabupaten/kota. ` +
                    `Keduanya tercatat pada tahun yang sama, 2025; grafik tidak menyiratkan sebab-akibat.`
        );
        if (window.jatengMaps && typeof window.jatengMaps.updateProduction === "function") {
            window.jatengMaps.updateProduction(productionRecords, selected, selectedMapMetric());
        }
    }

    function createChart(id, config) {
        const canvas = document.getElementById(id);
        if (!canvas || !window.Chart) {
            throw new Error(`Grafik ${id} atau pustaka Chart.js tidak tersedia.`);
        }
        config.options = { ...config.options, animation: false };
        const chart = new Chart(canvas, config);
        canvas.classList.add("chart-ready");
        chartInstances.push(chart);
        const container = canvas.closest(".chart-frame, .mini-chart");
        if (container) container.classList.remove("is-loading");

        const animate = () => {
            if (canvas.dataset.animated === "true") return;
            canvas.dataset.animated = "true";
            chart.options.animation = {
                duration: 420,
                easing: "easeOutQuart"
            };
            chart.update();
        };
        if (chartObserver) chartObserver.observe(canvas);
        else animate();
        return chart;
    }

    function axisOptions() {
        return {
            color: colors.muted,
            grid: { color: colors.line },
            ticks: { color: colors.muted }
        };
    }

    function miniLineOptions(minimum) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            scales: {
                x: { display: false, grid: { display: false } },
                y: {
                    display: false,
                    grid: { display: false },
                    ...(minimum === undefined ? {} : { min: minimum })
                }
            },
            elements: { line: { tension: 0 }, point: { radius: 0 } }
        };
    }

    function parseProduction(csv) {
        const rows = parseCsv(csv, { header: true, skipEmptyLines: true })
            .map(row => ({
                name: String(row["Kabupaten/Kota"] ?? "").trim(),
                harvest: numericValue(row["Luas Panen Tanaman Padi (ha) (Ha)"]),
                productivity: numericValue(row["Produktivitas Tanaman Padi (ku/ha) (Ku/ha)"]),
                production: numericValue(row["Rekap Produksi Padi (ton) (Ton)"])
            }))
            .filter(row => row.name && row.harvest !== null && row.production !== null);

        const province = rows.find(row => row.name === "Jawa Tengah") || null;
        const districts = rows.filter(row => row.name !== "Jawa Tengah");
        if (districts.length !== 35) {
            throw new Error(`Data produksi berisi ${districts.length} wilayah, bukan 35 kabupaten/kota.`);
        }
        productionRecords = districts;
        populateRegionFilter(districts);

        const ranked = [...districts].sort((a, b) => b.production - a.production);
        const rankCanvasData = {
            labels: ranked.map(row => row.name),
            datasets: [{
                label: "Produksi (ton GKG)",
                data: ranked.map(row => row.production),
                backgroundColor: colors.green,
                borderRadius: 2,
                barThickness: 15
            }]
        };

        productionChart = createChart("productionChart", {
            type: "bar",
            data: rankCanvasData,
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: context => `${integerFormat.format(context.raw)} ton GKG`
                        }
                    }
                },
                scales: {
                    x: {
                        ...axisOptions(),
                        beginAtZero: true,
                        title: { display: true, text: "Produksi (ton GKG)", color: colors.muted },
                        ticks: { ...axisOptions().ticks, callback: value => integerFormat.format(value) }
                    },
                    y: { ...axisOptions(), reverse: true, grid: { display: false } }
                }
            }
        });

        relationshipChart = createChart("relationshipChart", {
            type: "scatter",
            data: {
                datasets: [{
                    label: "Kabupaten/kota",
                    data: districts.map(row => ({
                        x: row.harvest,
                        y: row.production,
                        name: row.name
                    })),
                    backgroundColor: colors.gold,
                    borderColor: colors.green,
                    pointRadius: 5,
                    pointHoverRadius: 7
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: items => items[0] ? items[0].raw.name : "",
                            label: context => [
                                `Luas panen: ${integerFormat.format(context.raw.x)} ha`,
                                `Produksi: ${integerFormat.format(context.raw.y)} ton GKG`
                            ]
                        }
                    }
                },
                scales: {
                    x: {
                        ...axisOptions(),
                        title: { display: true, text: "Luas panen (ha)", color: colors.muted },
                        ticks: { ...axisOptions().ticks, callback: value => integerFormat.format(value) }
                    },
                    y: {
                        ...axisOptions(),
                        title: { display: true, text: "Produksi (ton GKG)", color: colors.muted },
                        ticks: { ...axisOptions().ticks, callback: value => integerFormat.format(value) }
                    }
                }
            }
        });

        const highest = ranked[0];
        const lowest = ranked[ranked.length - 1];
        setText("metricProductionRegion", highest.name);
        setMetric("metricProductionValue", highest.production, 0);
        const provinceProduction = province
            ? ` Total provinsi: ${integerFormat.format(province.production)} ton GKG.`
            : "";
        productionSummary =
            `${highest.name} mencatat produksi tertinggi (${integerFormat.format(highest.production)} ton GKG); ` +
            `${lowest.name} terendah (${integerFormat.format(lowest.production)} ton GKG) dari 35 kabupaten/kota pada 2025.${provinceProduction}`;

        const topFive = ranked.slice(0, 5).reverse();
        createChart("homeProductionChart", {
            type: "bar",
            data: {
                labels: topFive.map(row => row.name),
                datasets: [{
                    data: topFive.map(row => row.production),
                    backgroundColor: colors.green,
                    barThickness: 12
                }]
            },
            options: {
                indexAxis: "y",
                ...miniLineOptions(),
                scales: {
                    x: { display: false, grid: { display: false } },
                    y: { display: true, grid: { display: false }, ticks: { color: colors.muted, font: { size: 10 } } }
                }
            }
        });

        setText(
            "homeProductionFinding",
            `${highest.name} menghasilkan ${integerFormat.format(highest.production)} ton GKG pada 2025, tertinggi di antara 35 kabupaten/kota.`
        );
        applyProductionFilter();
    }

    function parsePriceObservations(csv) {
        const rows = parseCsv(csv, { skipEmptyLines: false });
        return rows.slice(5)
            .filter(row => row[0] && row[0].trim())
            .map(row => {
                const [city, ...qualityParts] = row[0].split(",");
                return {
                    row,
                    city: city.trim(),
                    quality: qualityParts.join(",").trim()
                };
            });
    }

    function calculateMonthlyPrices(city, quality) {
        if (city === undefined) city = priceCityFilter ? priceCityFilter.value : "";
        if (quality === undefined) quality = priceQualityFilter ? priceQualityFilter.value : "";
        const observations = priceObservations.filter(item =>
            (!city || item.city === city) && (!quality || item.quality === quality)
        );
        const weeklyGroupStarts = [1, 13, 25, 37, 49];
        const monthly = monthNames.map((month, monthIndex) => {
            const prices = [];
            observations.forEach(row => {
                weeklyGroupStarts.forEach(start => {
                    const value = numericValue(row.row[start + monthIndex]);
                    if (value !== null && value > 0) prices.push(value);
                });
            });
            return {
                month,
                value: prices.length
                    ? prices.reduce((sum, value) => sum + value, 0) / prices.length
                    : null,
                observations: prices.length
            };
        });

        const missing = monthly.filter(item => item.value === null);
        if (missing.length && !city && !quality) {
            throw new Error(`Tidak ada kutipan mingguan valid untuk: ${missing.map(item => item.month).join(", ")}.`);
        }
        return monthly;
    }

    function updatePriceFilterOptions() {
        if (!priceCityFilter || !priceQualityFilter) return;
        const previousCity = priceCityFilter.value;
        const previousQuality = priceQualityFilter.value;
        const cities = [...new Set(priceObservations.map(item => item.city))]
            .sort((a, b) => a.localeCompare(b, "id"));
        priceCityFilter.replaceChildren(new Option("Semua wilayah", ""));
        cities.forEach(city => priceCityFilter.add(new Option(city, city)));
        priceCityFilter.value = cities.includes(previousCity) ? previousCity : "";

        const city = priceCityFilter.value;
        const qualities = [...new Set(priceObservations
            .filter(item => !city || item.city === city)
            .map(item => item.quality))]
            .sort((a, b) => a.localeCompare(b, "id"));
        priceQualityFilter.replaceChildren(new Option("Semua kualitas", ""));
        qualities.forEach(quality => priceQualityFilter.add(new Option(quality, quality)));
        priceQualityFilter.value = qualities.includes(previousQuality) ? previousQuality : "";
    }

    function updatePriceInsight(monthly) {
        const available = monthly.filter(item => item.value !== null);
        const city = priceCityFilter ? priceCityFilter.value : "";
        const quality = priceQualityFilter ? priceQualityFilter.value : "";
        const selection = [city, quality].filter(Boolean).join(" · ") || "Semua wilayah dan kualitas";
        setText(
            "priceFilterStatus",
            `${selection} · ${available.length} dari 12 bulan memiliki kutipan valid`
        );
        if (!available.length) {
            setText("priceInsight", `Belum ada kutipan valid untuk pilihan ${selection}.`);
            return;
        }
        const first = available[0];
        const last = available[available.length - 1];
        const highest = available.reduce((best, item) => item.value > best.value ? item : best);
        const lowest = available.reduce((best, item) => item.value < best.value ? item : best);
        const change = ((last.value - first.value) / first.value) * 100;
        const trend = change >= 0 ? "naik" : "turun";
        const range = available.length === 12
            ? "Januari ke Desember"
            : `${first.month} ke ${last.month}`;
        setText(
            "priceInsight",
            `Untuk ${selection.toLowerCase()}, harga tertinggi tercatat pada ${highest.month} ` +
            `(Rp${integerFormat.format(highest.value)}/kg) dan terendah pada ${lowest.month} ` +
            `(Rp${integerFormat.format(lowest.value)}/kg). Dari ${range}, rata-rata ${trend} ` +
            `${percentFormat.format(Math.abs(change))}%.`
        );
    }

    function applyPriceFilters() {
        if (!priceChart) return;
        const monthly = calculateMonthlyPrices();
        const values = monthly.map(item => item.value);
        const available = monthly.filter(item => item.value !== null);
        const maxValue = available.length ? Math.max(...available.map(item => item.value)) : null;
        const minValue = available.length ? Math.min(...available.map(item => item.value)) : null;
        priceChart.data.datasets[0].data = values;
        priceChart.data.datasets[0].pointBackgroundColor = values.map(value =>
            value === null ? colors.orange
                : value === maxValue ? colors.gold
                    : value === minValue ? "#C95328" : colors.orange
        );
        priceChart.data.datasets[0].pointBorderColor = priceChart.data.datasets[0].pointBackgroundColor;
        priceChart.data.datasets[0].pointRadius = values.map(value =>
            value !== null && (value === maxValue || value === minValue) ? 7 : 3
        );
        priceChart.update();
        updatePriceInsight(monthly);
    }

    function renderPrices(csv) {
        priceObservations = parsePriceObservations(csv);
        updatePriceFilterOptions();
        const monthly = calculateMonthlyPrices();
        const overallMonthly = calculateMonthlyPrices("", "");
        const values = monthly.map(item => item.value);
        const available = monthly.filter(item => item.value !== null);
        const maxValue = available.length ? Math.max(...available.map(item => item.value)) : null;
        const minValue = available.length ? Math.min(...available.map(item => item.value)) : null;
        const pointColors = values.map(value =>
            value === maxValue ? colors.gold : value === minValue ? "#C95328" : colors.orange
        );
        const pointRadii = values.map(value =>
            value !== null && (value === maxValue || value === minValue) ? 7 : 3
        );
        const datasets = [{
            label: "Rata-rata harga mingguan (Rp/kg)",
            data: values,
            borderColor: colors.orange,
            backgroundColor: pointColors,
            pointBackgroundColor: pointColors,
            pointBorderColor: pointColors,
            pointRadius: pointRadii,
            pointHoverRadius: 8,
            borderWidth: 3,
            tension: 0,
            fill: false
        }];
        const priceOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: context => `Rp${integerFormat.format(context.raw)}/kg`
                    }
                }
            },
            scales: {
                x: { ...axisOptions(), grid: { display: false } },
                y: {
                    ...axisOptions(),
                    beginAtZero: false,
                    title: { display: true, text: "Rupiah per kilogram", color: colors.muted },
                    ticks: {
                        ...axisOptions().ticks,
                        callback: value => `Rp${integerFormat.format(value)}`
                    }
                }
            }
        };

        priceChart = createChart("priceChart", {
            type: "line",
            data: { labels: monthNames, datasets },
            options: priceOptions
        });
        const overallValues = overallMonthly.map(item => item.value);
        createChart("homePriceChart", {
            type: "line",
            data: { labels: monthNames, datasets: [{
                label: "Rata-rata harga mingguan (Rp/kg)",
                data: overallValues,
                borderColor: colors.orange,
                backgroundColor: colors.orange,
                pointRadius: 0,
                pointHoverRadius: 0,
                borderWidth: 2,
                tension: 0
            }] },
            options: miniLineOptions()
        });

        const first = overallMonthly[0];
        const last = overallMonthly[overallMonthly.length - 1];
        setMetric("metricPriceValue", last.value, 2);
        const change = ((last.value - first.value) / first.value) * 100;
        const highest = overallMonthly.reduce((best, item) => item.value > best.value ? item : best);
        const lowest = overallMonthly.reduce((best, item) => item.value < best.value ? item : best);
        const movement = change >= 0 ? "naik" : "turun";
        const changeText = percentFormat.format(Math.abs(change));
        setText(
            "priceInsight",
            `Tertinggi terjadi pada ${highest.month} (${`Rp${integerFormat.format(highest.value)}/kg`}); ` +
            `terendah pada ${lowest.month} (${`Rp${integerFormat.format(lowest.value)}/kg`}). ` +
            `Dari Januari ke Desember, rata-rata berubah ${movement} ${changeText}% ` +
            `(Rp${integerFormat.format(first.value)} menjadi Rp${integerFormat.format(last.value)}/kg).`
        );
        setText(
            "homePriceFinding",
            `Rata-rata kutipan mingguan beras ${movement} ${changeText}% dari Januari ke Desember 2025, ` +
            `dari Rp${integerFormat.format(first.value)} menjadi Rp${integerFormat.format(last.value)}/kg.`
        );
        applyPriceFilters();
    }

    function parseNtp(csv) {
        const rows = parseCsv(csv, { skipEmptyLines: false });
        const headers = rows[2].slice(1, 7).map(value => value.trim());
        const monthly = rows.slice(4)
            .filter(row => row[0] && monthNames.includes(row[0].trim()))
            .map(row => {
                const series = row.slice(1, 7).map(numericValue);
                return {
                    month: row[0].trim(),
                    series,
                    value: series[5]
                };
            })
            .filter(row => row.value !== null);
        if (monthly.length !== 12) {
            throw new Error(`Data NTP berisi ${monthly.length} bulan, bukan 12 bulan pada 2025.`);
        }
        return { headers, monthly };
    }

    function updateNtpFilterOptions(headers) {
        if (!ntpSeriesFilter) return;
        const previous = ntpSeriesFilter.value;
        ntpSeriesFilter.replaceChildren();
        headers.forEach((header, index) => {
            const label = header === "Indeks" ? "Indeks NTP" : header;
            ntpSeriesFilter.add(new Option(label, String(index + 1)));
        });
        ntpSeriesFilter.value = headers[Number(previous) - 1] ? previous : "6";
    }

    function applyNtpSeries() {
        if (!ntpChart || !ntpMonthly.length) return;
        const column = Number(ntpSeriesFilter ? ntpSeriesFilter.value : 6);
        const seriesLabel = ntpSeriesFilter
            ? ntpSeriesFilter.selectedOptions[0].textContent
            : "Indeks NTP";
        const values = ntpMonthly.map(item => item.series[column - 1]);
        const available = ntpMonthly
            .map((item, index) => ({ month: item.month, value: values[index] }))
            .filter(item => item.value !== null);
        ntpChart.data.datasets[0].label = seriesLabel;
        ntpChart.data.datasets[0].data = values;
        ntpChart.update();
        if (!available.length) {
            setText("farmerInsight", `Belum ada data untuk seri ${seriesLabel}.`);
            return;
        }
        const first = available[0];
        const last = available[available.length - 1];
        const change = last.value - first.value;
        const range = available.length === 12
            ? "Januari ke Desember"
            : `${first.month} ke ${last.month}`;
        setText(
            "farmerInsight",
            `${seriesLabel}: ${last.month} 2025 tercatat ${decimalFormat.format(last.value)} indeks. ` +
            `Dari ${range}, nilainya ${change >= 0 ? "naik" : "turun"} ` +
            `${decimalFormat.format(Math.abs(change))} poin.`
        );
    }

    function renderNtp(csv) {
        const parsed = parseNtp(csv);
        ntpMonthly = parsed.monthly;
        updateNtpFilterOptions(parsed.headers);
        const monthly = ntpMonthly;
        const values = monthly.map(item => item.value);
        const benchmark = {
            label: "Acuan indeks 100",
            data: monthly.map(() => 100),
            borderColor: colors.gold,
            borderDash: [6, 5],
            pointRadius: 0,
            borderWidth: 2,
            tension: 0,
            fill: false
        };
        const indexLine = {
            label: "Indeks NTP",
            data: values,
            borderColor: colors.blue,
            backgroundColor: colors.blue,
            pointBackgroundColor: colors.blue,
            pointRadius: 4,
            borderWidth: 3,
            tension: 0,
            fill: false
        };
        const ntpOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: colors.text } } },
            scales: {
                x: { ...axisOptions(), grid: { display: false } },
                y: {
                    ...axisOptions(),
                    beginAtZero: false,
                    title: { display: true, text: "Indeks", color: colors.muted }
                }
            }
        };
        ntpChart = createChart("ntpChart", {
            type: "line",
            data: { labels: monthNames, datasets: [indexLine, benchmark] },
            options: ntpOptions
        });
        createChart("homeNtpChart", {
            type: "line",
            data: {
                labels: monthNames,
                datasets: [
                    { ...indexLine, pointRadius: 0, borderWidth: 2 },
                    { ...benchmark, borderWidth: 1 }
                ]
            },
            options: miniLineOptions(100)
        });

        const first = monthly[0];
        const last = monthly[monthly.length - 1];
        setMetric("metricNtpValue", last.value, 2);
        const change = last.value - first.value;
        setText(
            "homeNtpFinding",
            `NTP mencapai ${decimalFormat.format(last.value)} indeks pada Desember 2025, ` +
            `${change >= 0 ? "naik" : "turun"} ${decimalFormat.format(Math.abs(change))} poin dari Januari.`
        );
        applyNtpSeries();
    }

    async function initializeData() {
        if (isLoading) return;
        isLoading = true;
        chartInstances.splice(0).forEach(chart => chart.destroy());
        productionChart = null;
        relationshipChart = null;
        priceChart = null;
        ntpChart = null;
        if (chartObserver) chartObserver.disconnect();
        chartObserver = "IntersectionObserver" in window
            ? new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        const canvas = entry.target;
                        const chart = chartInstances.find(item => item.canvas === canvas);
                        if (!chart) return;
                        canvas.dataset.animated = "true";
                        chart.options.animation = {
                            duration: 420,
                            easing: "easeOutQuart"
                        };
                        chart.update();
                        chartObserver.unobserve(canvas);
                    }
                });
            }, { threshold: 0.15 })
            : null;
        document.querySelectorAll(".chart-frame, .mini-chart, .metric-card")
            .forEach(element => element.classList.add("is-loading"));
        const status = document.getElementById("datasetStatus");
        const tasks = [
            { name: "Produksi padi", file: dataFiles.production, render: parseProduction },
            { name: "Harga beras", file: dataFiles.price, render: renderPrices },
            { name: "NTP", file: dataFiles.ntp, render: renderNtp }
        ];

        try {
            if (status) status.textContent = "Memuat CSV sumber BPS Provinsi Jawa Tengah...";
            const results = await Promise.allSettled(tasks.map(async task => {
                const csv = await fetchCsv(task.file);
                task.render(csv);
                return task.name;
            }));
            const errors = [];
            results.forEach((result, index) => {
                if (result.status === "rejected") {
                    const reason = result.reason instanceof Error
                        ? result.reason.message
                        : String(result.reason);
                    errors.push(`${tasks[index].name}: ${reason}`);
                }
            });

            if (status) {
                const sourcePeriod = "Sumber: BPS Provinsi Jawa Tengah · periode data: 2025.";
                status.textContent = errors.length
                    ? `${sourcePeriod} Sebagian visualisasi gagal dimuat: ${errors.join(" ")}`
                    : sourcePeriod;
            }
            return errors;
        } finally {
            document.querySelectorAll(".chart-frame, .mini-chart, .metric-card")
                .forEach(element => element.classList.remove("is-loading"));
            isLoading = false;
        }
    }

    if (regionFilter) regionFilter.addEventListener("change", applyProductionFilter);
    if (priceCityFilter) {
        priceCityFilter.addEventListener("change", () => {
            updatePriceFilterOptions();
            applyPriceFilters();
        });
    }
    if (priceQualityFilter) priceQualityFilter.addEventListener("change", applyPriceFilters);
    if (ntpSeriesFilter) ntpSeriesFilter.addEventListener("change", applyNtpSeries);
    mapMetricFilters.forEach(filter => {
        filter.addEventListener("change", () => syncMapMetric(filter.value));
    });
    window.jatengData = { reload: initializeData };

    initializeData().catch(error => {
        const status = document.getElementById("datasetStatus");
        if (status) status.textContent = `Pemuatan data gagal: ${error.message}`;
        console.error("Gagal memuat data JATENG DATA:", error);
    });

    window.jatengCharts = {
        resize() {
            chartInstances.forEach(chart => chart.resize());
        }
    };
});
