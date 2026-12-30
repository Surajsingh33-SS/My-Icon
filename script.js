/**
 * ============================================================================
 * ICON MAKER PRO — CORE JAVASCRIPT APPLICATION
 * Advanced 24×24 Vector Drawing Engine, Multi-Project Manager & Studio UI
 * ============================================================================
 */

(function () {
    "use strict";
    // Treat stored/imported SVG markup as untrusted. Keep a conservative SVG-only
    // subset for previews; scripts, event handlers, foreign content, external
    // references, CSS and animation elements are deliberately discarded.
    function sanitizeSVGPreview(markup) {
        if (typeof markup !== "string" || markup.length > 200000 ||
            typeof window.DOMPurify?.sanitize !== "function") return "";

        // DOMPurify handles known SVG/HTML parsing hazards; the app-specific
        // allowlist below further limits previews to the vector primitives used
        // by Icon Maker Pro. Keep this fail-closed if the library is unavailable.
        const sanitizedMarkup = window.DOMPurify.sanitize(markup, {
            USE_PROFILES: { svg: true },
            FORBID_TAGS: ["foreignObject", "script", "style", "animate", "animateMotion", "animateTransform", "set"],
            FORBID_ATTR: ["style"],
            RETURN_TRUSTED_TYPE: false
        });
        const parsed = new DOMParser().parseFromString(sanitizedMarkup, "image/svg+xml");
        const root = parsed.documentElement;
        if (!root || root.localName.toLowerCase() !== "svg" ||
            parsed.querySelector("parsererror")) return "";

        const allowedTags = new Set([
            "svg", "g", "path", "circle", "ellipse", "rect", "line",
            "polyline", "polygon", "defs", "clipPath", "mask",
            "linearGradient", "radialGradient", "stop", "title", "desc"
        ]);
        const allowedAttrs = new Set([
            "xmlns", "viewBox", "width", "height", "preserveAspectRatio",
            "d", "points", "x", "y", "x1", "y1", "x2", "y2",
            "cx", "cy", "r", "rx", "ry", "fill", "fill-rule",
            "fill-opacity", "stroke", "stroke-width", "stroke-linecap",
            "stroke-linejoin", "stroke-miterlimit", "stroke-dasharray",
            "stroke-dashoffset", "stroke-opacity", "opacity", "transform",
            "id", "clip-path", "mask", "gradientUnits", "gradientTransform",
            "spreadMethod", "offset", "stop-color", "stop-opacity",
            "fx", "fy"
        ]);
        const isSafeAttributeValue = value => {
            const normalized = String(value || "").trim();
            if (/javascript:|data:|https?:|\/\//i.test(normalized)) return false;
            return !normalized.includes("url(") ||
                /^url\(#[A-Za-z0-9_.:-]+\)$/i.test(normalized);
        };

        const elements = [...root.querySelectorAll("*")].reverse();
        for (const element of elements) {
            if (!allowedTags.has(element.localName)) {
                element.remove();
                continue;
            }
            for (const attribute of [...element.attributes]) {
                if (!allowedAttrs.has(attribute.name) ||
                    /^on/i.test(attribute.name) ||
                    !isSafeAttributeValue(attribute.value)) {
                    element.removeAttribute(attribute.name);
                }
            }
        }
        for (const attribute of [...root.attributes]) {
            if (!allowedAttrs.has(attribute.name) ||
                /^on/i.test(attribute.name) ||
                !isSafeAttributeValue(attribute.value)) {
                root.removeAttribute(attribute.name);
            }
        }
        return new XMLSerializer().serializeToString(root);
    }


    // App-styled replacement for browser alert/confirm/prompt dialogs.
    function showAppDialog({ title = "Icon Maker Pro", message = "", input = false, confirmText = "Continue", cancelText = "Cancel", danger = false } = {}) {
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "app-dialog-overlay";
            const panel = document.createElement("section");
            panel.className = "app-dialog";
            panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true");
            const header = document.createElement("div"); header.className = "app-dialog-header";
            const heading = document.createElement("h3"); heading.textContent = title;
            const close = document.createElement("button"); close.type = "button"; close.className = "app-dialog-close";
            close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12" /></svg>';
            close.setAttribute("aria-label", "Close dialog"); close.title = "Close";
            header.append(heading, close);
            const body = document.createElement("p"); body.textContent = message;
            panel.append(header, body);
            let field = null;
            if (input) { field = document.createElement("input"); field.className = "app-dialog-input"; field.type = "text"; field.placeholder = "Enter a name"; panel.append(field); }
            const actions = document.createElement("div"); actions.className = "app-dialog-actions";
            const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "btn btn-secondary"; cancel.textContent = cancelText;
            const accept = document.createElement("button"); accept.type = "button"; accept.className = danger ? "btn btn-danger" : "btn btn-primary"; accept.textContent = confirmText;
            actions.append(cancel, accept); panel.append(actions); overlay.append(panel); document.body.append(overlay);
            let finished = false;
            const onKey = event => {
                if (event.key === "Escape") finish(false);
                if (event.key === "Enter" && field && document.activeElement === field) finish(true);
            };
            const finish = confirmed => {
                if (finished) return;
                finished = true;
                document.removeEventListener("keydown", onKey);
                const result = { confirmed, value: field ? field.value : undefined };
                overlay.remove(); resolve(result);
            };
            close.addEventListener("click", () => finish(false));
            cancel.addEventListener("click", () => finish(false)); accept.addEventListener("click", () => finish(true));
            overlay.addEventListener("click", event => { if (event.target === overlay) finish(false); });
            document.addEventListener("keydown", onKey); (field || accept).focus();
        });
    }


    // =====================================
    // CUSTOM STYLED SELECT DROPDOWNS
    // =====================================

    function createStyledDropdown(select, type) {
        if (!select) return null;

        const wrapper = document.createElement("div");
        wrapper.className = "styled-select";
        wrapper.dataset.select = type;

        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "styled-select-trigger";
        trigger.setAttribute("aria-haspopup", "listbox");
        trigger.setAttribute("aria-expanded", "false");

        const label = document.createElement("span");
        label.className = "styled-select-label";
        const gridModeIcons = {
            full: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 3v18" />
            <path d="M3 15h18" />
            <path d="M3 9h18" />
            <path d="M9 3v18" />
            <rect x="3" y="3" width="18" height="18" rx="2" />
        </svg>
    `,
            keyframe: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3v18" />
            <path d="M3 12h18" />
            <rect x="3" y="3" width="18" height="18" rx="2" />
        </svg>
    `,
            clean: `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 9.344V3" />
            <path d="m2 2 20 20" />
            <path d="M20.414 20.414A2 2 0 0119 21H5a2 2 0 01-2-2V5a2 2 0 01.586-1.414" />
            <path d="M20.656 15H21" />
            <path d="M21 9h-6.344" />
            <path d="M3 15h12v6" />
            <path d="M3 9h6v12" />
            <path d="M8.656 3H19a2 2 0 012 2v10.343" />
            <path d="M9 3v.344" />
        </svg>
    `
        };

        const chevron = document.createElement("span");
        chevron.className = "styled-select-chevron";
        chevron.setAttribute("aria-hidden", "true");

        trigger.append(label);

        if (type !== "grid-mode") {
            trigger.append(chevron);
        }

        const menu = document.createElement("div");
        menu.className = "styled-select-menu";
        menu.setAttribute("role", "listbox");

        function close() {
            wrapper.classList.remove("open");
            trigger.setAttribute("aria-expanded", "false");
        }

        function refresh() {
            const selectedOption = select.selectedOptions[0];

            if (type === "grid-mode") {
                label.innerHTML = gridModeIcons[select.value] || "";
                trigger.title = selectedOption?.textContent || "Grid Display Mode";
                trigger.setAttribute(
                    "aria-label",
                    `Grid Display Mode: ${selectedOption?.textContent || ""}`
                );
            } else {
                label.textContent = selectedOption?.textContent || "";
            }

            menu.innerHTML = "";

            Array.from(select.options).forEach(option => {
                const item = document.createElement("button");

                item.type = "button";
                item.className = "styled-select-option";
                item.setAttribute("role", "option");
                item.setAttribute(
                    "aria-selected",
                    String(option.value === select.value)
                );

                if (type === "grid-mode") {
                    const icon = document.createElement("span");
                    icon.className = "styled-select-option-icon";
                    icon.innerHTML = gridModeIcons[option.value] || "";

                    const text = document.createElement("span");
                    text.className = "styled-select-option-label";
                    text.textContent = option.textContent;

                    item.append(icon, text);
                } else {
                    item.textContent = option.textContent;
                }

                if (option.value === select.value) {
                    item.classList.add("selected");
                }

                item.addEventListener("click", () => {
                    select.value = option.value;

                    close();
                    refresh();

                    // Keep the original select's existing change listeners working.
                    select.dispatchEvent(
                        new Event("change", { bubbles: true })
                    );
                });

                menu.appendChild(item);
            });
        }

        trigger.addEventListener("click", event => {
            event.stopPropagation();

            const shouldOpen = !wrapper.classList.contains("open");

            // Close any other custom dropdown first.
            document.querySelectorAll(".styled-select.open").forEach(openDropdown => {
                if (openDropdown !== wrapper) {
                    openDropdown.classList.remove("open");

                    openDropdown
                        .querySelector(".styled-select-trigger")
                        ?.setAttribute("aria-expanded", "false");
                }
            });

            wrapper.classList.toggle("open", shouldOpen);
            trigger.setAttribute("aria-expanded", String(shouldOpen));
        });

        // Close when clicking outside this dropdown.
        document.addEventListener("click", event => {
            if (!wrapper.contains(event.target)) {
                close();
            }
        });

        // Close when Escape is pressed.
        document.addEventListener("keydown", event => {
            if (event.key === "Escape") {
            if (homeScreen?.classList.contains("mobile-sidebar-open")) {
                setMobileSidebarOpen(false);
                return;
            }
                close();
            }
        });

        wrapper.append(trigger, menu);

        select.insertAdjacentElement("afterend", wrapper);
        select.classList.add("native-select-hidden");

        refresh();

        return { refresh, close };
    }
    // ========================================================================
    // 1. CONSTANTS & DOM REFERENCES
    // ========================================================================
    const SVG_NS = "http://www.w3.org/2000/svg";
    const PROJECT_STORAGE_KEY = "iconMakerProject"; // Legacy key
    const PROJECTS_STORAGE_KEY = "iconMakerProjects";
    const PROJECTS_RECOVERY_STORAGE_KEY = "iconMakerProjectsRecovery";
    const LEGACY_PROJECT_RECOVERY_STORAGE_KEY = "iconMakerProjectRecovery";
    const THEME_STORAGE_KEY = "iconMakerTheme";
    const ACCENT_STORAGE_KEY = "iconMakerAccent";
    const VIEW_MODE_STORAGE_KEY = "iconMakerViewMode";
    const CUSTOMIZATION_STORAGE_KEY = "iconMakerGlobalCustomization";
    const PROJECT_FORMAT_VERSION = 1;

    const DEFAULT_ACCENT = "#ff0077";
    const ALLOWED_ACCENTS = [
        "#ff0077", "#a200ff", "#0084ff", "#00ffee",
        "#00ff73", "#a6ff00", "#f56565", "#ff0000"
    ];

    // Core Canvas & Tools
    const tools = document.querySelectorAll(".tool");
    const workspace = document.getElementById("workspace");
    const workspaceContainer = document.querySelector(".workspace-container");
    const layerList = document.getElementById("layer-list");
    const layerCount = document.getElementById("layer-count");
    const pathStyleToggle = document.getElementById("path-style-toggle");
    const deleteButton = document.getElementById("delete-shape");

    // Guidelines, Safe Area & Highlights
    const showGuidelinesCheckbox = document.getElementById("show-guidelines");
    const workspaceGuidelines = document.getElementById("workspace-guidelines");
    const showCoordinatesCheckbox = document.getElementById("show-coordinates");
    const coordinateLabels = document.getElementById("coordinate-labels");
    const gridHighlightToggle = document.getElementById("show-grid-highlight");
    const gridHoverMarker = document.getElementById("grid-hover-marker");
    const showSafeAreaCheckbox = document.getElementById("show-safe-area");
    const safeAreaRect = document.getElementById("safe-area-rect");
    const dotGridBg = document.getElementById("dot-grid-bg");
    const customMirrorAxesGroup = document.getElementById("custom-mirror-axes");
    const symmetryPreviewLayer = document.getElementById("symmetry-preview-layer");
    const endpointSnapIndicator = document.getElementById("endpoint-snap-indicator");
    const marqueeSelectionBox = document.getElementById("marquee-selection-box");

    // Artboard Size Selector
    const artboardSizeSelector = document.getElementById("artboard-size-selector");
    const artboardSizeButtons = artboardSizeSelector?.querySelectorAll(".size-btn") || [];
    const workspaceDimenLabel = document.querySelector(".workspace-dimen");

    // History & Actions
    const undoButton = document.getElementById("undo-btn");
    const redoButton = document.getElementById("redo-btn");

    // Floating View Controls
    const floatZoomIn = document.getElementById("float-zoom-in");
    const floatZoomOut = document.getElementById("float-zoom-out");
    const floatZoomLevel = document.getElementById("float-zoom-level");
    const gridModeSelect = document.getElementById("grid-mode-select");

    const gridModeDropdown = createStyledDropdown(
        gridModeSelect,
        "grid-mode"
    );

    // Zoom & Pan (Sidebar Controls)
    const zoomInButton = document.getElementById("zoom-in");
    const zoomOutButton = document.getElementById("zoom-out");
    const zoomResetButton = document.getElementById("zoom-reset");
    const zoomLevelText = document.getElementById("zoom-level");
    const floatZoomResetButton = document.getElementById("float-zoom-reset");

    // Live Symmetry Controls
    const liveSymmetryHCheckbox = document.getElementById("live-symmetry-h");
    const liveSymmetryVCheckbox = document.getElementById("live-symmetry-v");
    const customMirrorToolBtn = document.getElementById("custom-mirror-tool-btn");
    const mirrorAxisModeSelect = document.getElementById("mirror-axis-mode");
    const mirrorAxisModeDropdown = createStyledDropdown(mirrorAxisModeSelect, "mirror-axis-mode");
    const mirrorAxisCountInput = document.getElementById("mirror-axis-count");

    // Properties & Measurements
    const propertiesPanel = document.getElementById("properties-panel");
    const propertiesSelection = document.getElementById("properties-selection");
    const propertiesFields = document.getElementById("properties-fields");
    const measurementPanel = document.getElementById("measurement-panel");
    const measurementSelection = document.getElementById("measurement-selection");
    const measurementFields = document.getElementById("measurement-fields");

    // SVG Source
    const svgCode = document.getElementById("svg-code");
    const copyCodeButton = document.getElementById("copy-code");
    const applyCodeButton = document.getElementById("apply-code");

    // Topbar & Project Navigation
    const fileMenuButton = document.getElementById("file-menu-button");
    const fileDropdown = document.getElementById("file-dropdown");
    const newProjectButton = document.getElementById("new-project-button");
    const saveProjectButton = document.getElementById("save-project-button");
    const finishProjectButton = document.getElementById("finish-project-button");
    const homeSaveProjectButton = document.getElementById("home-save-project-button");
    const homeFinishProjectButton = document.getElementById("home-finish-project-button");
    const topbarExportBtn = document.getElementById("topbar-export-btn");
    const homeButton = document.getElementById("home-button");
    const logoHomeButton = document.getElementById("logo-home-button");
    const activeProjectNameLabel = document.getElementById("active-project-name");
    const saveStatusIndicator = document.getElementById("save-status-indicator");
    const exportProjectJsonBtn = document.getElementById("export-project-json-btn");
    const importProjectJsonBtn = document.getElementById("import-project-json-btn");
    const importProjectFileInput = document.getElementById("import-project-file-input");
    const shortcutsTriggerBtn = document.getElementById("shortcuts-trigger-btn");
    const mobileNewIconButton = document.getElementById("mobile-new-icon-button");
    const unfinishedProjectList = document.getElementById("unfinished-project-list");

    // Home Screen & Gallery
    const homeScreen = document.getElementById("home-screen");
    const mobileSidebarToggles = document.querySelectorAll(".mobile-sidebar-toggle");
    const mobileSidebarBackdrop = document.getElementById("mobile-sidebar-backdrop");

    function setMobileSidebarOpen(isOpen) {
        if (!homeScreen) return;
        homeScreen.classList.toggle("mobile-sidebar-open", isOpen);
        mobileSidebarToggles.forEach(toggle => {
            toggle.setAttribute("aria-expanded", String(isOpen));
            toggle.setAttribute(
                "aria-label",
                isOpen ? "Close navigation menu" : "Open navigation menu"
            );
        });
    }

    mobileSidebarToggles.forEach(toggle => {
        toggle.addEventListener("click", () => {
            setMobileSidebarOpen(!homeScreen.classList.contains("mobile-sidebar-open"));
        });
    });

    // Remember a separate exact position for each viewport size.
    const floatingSidebarToggles = document.querySelectorAll(
        ".home-view-section:not(#home-view-gallery) .mobile-sidebar-toggle"
    );
    const floatingTogglePositionKey = "iconMakerFloatingSidebarTogglePosition";
    let floatingToggleDrag = null;
    let floatingToggleHoldTimer = null;
    let suppressFloatingToggleClick = false;

    function getFloatingToggleViewport() {
        return { width: window.innerWidth, height: window.innerHeight };
    }

    function getFloatingToggleScreenKey() {
        // Use the physical display dimensions, not innerHeight: mobile browser
        // bars can change the viewport height between visits and refreshes.
        const displayWidth = window.screen?.width || window.innerWidth;
        const displayHeight = window.screen?.height || window.innerHeight;
        const orientation = displayWidth <= displayHeight ? "portrait" : "landscape";
        return `${displayWidth}x${displayHeight}:${orientation}`;
    }

    function readFloatingTogglePositions() {
        try {
            const saved = JSON.parse(localStorage.getItem(floatingTogglePositionKey));
            if (saved?.version === 3 && saved.screens && typeof saved.screens === "object") {
                return saved;
            }
            // Migrate the previous responsive position into the current screen.
            if (saved?.version === 2 && Number.isFinite(saved.xRatio) && Number.isFinite(saved.yRatio)) {
                return { version: 3, lastRatio: { xRatio: saved.xRatio, yRatio: saved.yRatio }, screens: {} };
            }
            if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
                const toggle = [...floatingSidebarToggles].find(item => item.getClientRects().length);
                const rect = toggle?.getBoundingClientRect();
                const viewport = getFloatingToggleViewport();
                return {
                    version: 3,
                    lastRatio: rect ? {
                        xRatio: Math.max(0, Math.min(1, saved.left / Math.max(1, viewport.width - rect.width))),
                        yRatio: Math.max(0, Math.min(1, saved.top / Math.max(1, viewport.height - rect.height)))
                    } : null,
                    screens: {}
                };
            }
        } catch (error) {
            console.warn("Could not read floating menu button position:", error);
        }
        return { version: 3, lastRatio: null, screens: {} };
    }

    function writeFloatingTogglePositions(saved) {
        try {
            localStorage.setItem(floatingTogglePositionKey, JSON.stringify(saved));
        } catch (error) {
            console.warn("Could not save floating menu button position:", error);
        }
    }

    function applyFloatingTogglePosition(position) {
        floatingSidebarToggles.forEach(toggle => {
            if (!toggle.getClientRects().length || getComputedStyle(toggle).position !== "fixed") return;
            const rect = toggle.getBoundingClientRect();
            const viewport = getFloatingToggleViewport();
            const maxLeft = Math.max(0, viewport.width - rect.width);
            const maxTop = Math.max(0, viewport.height - rect.height);
            const left = Math.round(Math.max(0, Math.min(1, position.xRatio)) * maxLeft);
            const top = Math.round(Math.max(0, Math.min(1, position.yRatio)) * maxTop);
            toggle.style.left = `${left}px`;
            toggle.style.top = `${top}px`;
            toggle.style.right = "auto";
            toggle.style.bottom = "auto";
        });
    }

    function getFloatingTogglePositionFromScreen() {
        const toggle = [...floatingSidebarToggles].find(item =>
            item.getClientRects().length && getComputedStyle(item).position === "fixed"
        );
        if (!toggle) return null;
        const rect = toggle.getBoundingClientRect();
        const viewport = getFloatingToggleViewport();
        const maxLeft = Math.max(0, viewport.width - rect.width);
        const maxTop = Math.max(0, viewport.height - rect.height);
        return {
            left: Math.round(Math.max(0, Math.min(maxLeft, rect.left))),
            top: Math.round(Math.max(0, Math.min(maxTop, rect.top))),
            xRatio: maxLeft ? Math.max(0, Math.min(1, rect.left / maxLeft)) : 0,
            yRatio: maxTop ? Math.max(0, Math.min(1, rect.top / maxTop)) : 0
        };
    }

    function saveFloatingTogglePosition(position) {
        if (!position) return;
        const saved = readFloatingTogglePositions();
        saved.screens[getFloatingToggleScreenKey()] = {
            left: position.left,
            top: position.top
        };
        saved.lastRatio = { xRatio: position.xRatio, yRatio: position.yRatio };
        writeFloatingTogglePositions(saved);
    }

    function keepFloatingToggleOnScreen() {
        if (!window.matchMedia("(max-width: 760px)").matches) return;
        const toggle = [...floatingSidebarToggles].find(item =>
            item.getClientRects().length && getComputedStyle(item).position === "fixed"
        );
        if (!toggle) return;

        const saved = readFloatingTogglePositions();
        const screenPosition = saved.screens[getFloatingToggleScreenKey()];
        if (screenPosition && Number.isFinite(screenPosition.left) && Number.isFinite(screenPosition.top)) {
            const rect = toggle.getBoundingClientRect();
            const viewport = getFloatingToggleViewport();
            const left = Math.max(0, Math.min(viewport.width - rect.width, screenPosition.left));
            const top = Math.max(0, Math.min(viewport.height - rect.height, screenPosition.top));
            toggle.style.left = `${left}px`;
            toggle.style.top = `${top}px`;
            toggle.style.right = "auto";
            toggle.style.bottom = "auto";
            return;
        }

        // A new screen size gets a responsive placement; returning to a known size
        // restores that size's own exact, previously saved coordinates.
        const rect = toggle.getBoundingClientRect();
        const viewport = getFloatingToggleViewport();
        const maxLeft = Math.max(0, viewport.width - rect.width);
        const maxTop = Math.max(0, viewport.height - rect.height);
        const ratio = saved.lastRatio || {
            xRatio: maxLeft ? Math.max(0, (maxLeft - 18) / maxLeft) : 0,
            yRatio: maxTop ? Math.max(0, (maxTop - 18) / maxTop) : 0
        };
        const left = Math.round(Math.max(0, Math.min(1, ratio.xRatio)) * maxLeft);
        const top = Math.round(Math.max(0, Math.min(1, ratio.yRatio)) * maxTop);
        toggle.style.left = `${left}px`;
        toggle.style.top = `${top}px`;
        toggle.style.right = "auto";
        toggle.style.bottom = "auto";
        saveFloatingTogglePosition({ left, top, xRatio: ratio.xRatio, yRatio: ratio.yRatio });
    }

    window.requestAnimationFrame(keepFloatingToggleOnScreen);

    floatingSidebarToggles.forEach(toggle => {
        toggle.addEventListener("pointerdown", event => {
            if (!window.matchMedia("(max-width: 760px)").matches || event.button !== 0) return;
            floatingToggleDrag = {
                toggle, pointerId: event.pointerId,
                startX: event.clientX, startY: event.clientY,
                moved: false, active: false
            };
            floatingToggleHoldTimer = window.setTimeout(() => {
                if (!floatingToggleDrag || floatingToggleDrag.toggle !== toggle) return;
                floatingToggleDrag.active = true;
                const rect = toggle.getBoundingClientRect();
                floatingToggleDrag.offsetX = floatingToggleDrag.startX - rect.left;
                floatingToggleDrag.offsetY = floatingToggleDrag.startY - rect.top;
                toggle.classList.add("is-repositioning");
                toggle.setPointerCapture?.(floatingToggleDrag.pointerId);
            }, 250);
        });

        toggle.addEventListener("pointermove", event => {
            if (!floatingToggleDrag || floatingToggleDrag.toggle !== toggle ||
                floatingToggleDrag.pointerId !== event.pointerId) return;
            if (!floatingToggleDrag.active) {
                if (Math.hypot(event.clientX - floatingToggleDrag.startX,
                    event.clientY - floatingToggleDrag.startY) > 8) {
                    window.clearTimeout(floatingToggleHoldTimer);
                    floatingToggleDrag = null;
                }
                return;
            }
            event.preventDefault();
            const rect = toggle.getBoundingClientRect();
            const viewport = getFloatingToggleViewport();
            const left = Math.max(0, Math.min(event.clientX - floatingToggleDrag.offsetX, viewport.width - rect.width));
            const top = Math.max(0, Math.min(event.clientY - floatingToggleDrag.offsetY, viewport.height - rect.height));
            toggle.style.left = `${left}px`;
            toggle.style.top = `${top}px`;
            toggle.style.right = "auto";
            toggle.style.bottom = "auto";
            floatingToggleDrag.moved = true;
        });

        const finishFloatingToggleDrag = event => {
            if (!floatingToggleDrag || floatingToggleDrag.toggle !== toggle ||
                floatingToggleDrag.pointerId !== event.pointerId) return;
            window.clearTimeout(floatingToggleHoldTimer);
            if (floatingToggleDrag.active && floatingToggleDrag.moved) {
                saveFloatingTogglePosition(getFloatingTogglePositionFromScreen());
                suppressFloatingToggleClick = true;
                window.setTimeout(() => { suppressFloatingToggleClick = false; }, 0);
            }
            toggle.classList.remove("is-repositioning");
            floatingToggleDrag = null;
        };
        toggle.addEventListener("pointerup", finishFloatingToggleDrag);
        toggle.addEventListener("pointercancel", finishFloatingToggleDrag);
        toggle.addEventListener("click", event => {
            if (suppressFloatingToggleClick) {
                event.preventDefault();
                event.stopImmediatePropagation();
                suppressFloatingToggleClick = false;
            }
        }, true);
    });

    const scheduleFloatingToggleReposition = () => {
        window.requestAnimationFrame(keepFloatingToggleOnScreen);
    };
    window.addEventListener("resize", scheduleFloatingToggleReposition);
    window.addEventListener("orientationchange", scheduleFloatingToggleReposition);
    window.visualViewport?.addEventListener("resize", scheduleFloatingToggleReposition);

    // The app returns to Gallery on refresh, so the floating controls may not
    // exist visibly during the first animation frame. Reapply the stored
    // position whenever a different home section becomes active.
    const floatingToggleSectionObserver = new MutationObserver(() => {
        scheduleFloatingToggleReposition();
    });
    document.querySelectorAll(".home-view-section:not(#home-view-gallery)").forEach(section => {
        floatingToggleSectionObserver.observe(section, {
            attributes: true,
            attributeFilter: ["class", "style", "hidden"]
        });
    });

    mobileSidebarBackdrop?.addEventListener("click", () => {
        setMobileSidebarOpen(false);
    });

    // Let the mobile side drawer follow a leftward swipe, then snap at halfway.
    const mobileSidebar = document.getElementById("home-sidebar");
    let sidebarSwipe = null;

    mobileSidebar?.addEventListener("touchstart", event => {
        if (!window.matchMedia("(max-width: 760px)").matches ||
            !homeScreen?.classList.contains("mobile-sidebar-open") ||
            event.touches.length !== 1) {
            sidebarSwipe = null;
            return;
        }

        const touch = event.touches[0];
        sidebarSwipe = {
            startX: touch.clientX,
            startY: touch.clientY,
            width: mobileSidebar.getBoundingClientRect().width,
            dragging: false
        };
    }, { passive: true });

    mobileSidebar?.addEventListener("touchmove", event => {
        if (!sidebarSwipe || event.touches.length !== 1) return;

        const touch = event.touches[0];
        const deltaX = touch.clientX - sidebarSwipe.startX;
        const deltaY = touch.clientY - sidebarSwipe.startY;

        if (!sidebarSwipe.dragging) {
            // Ignore vertical movement so scrolling and controls remain usable.
            if (Math.abs(deltaY) > Math.abs(deltaX) || Math.abs(deltaX) < 8) return;
            if (deltaX >= 0) return;
            sidebarSwipe.dragging = true;
            mobileSidebar.classList.add("is-swipe-dragging");
        }

        event.preventDefault();
        const offset = Math.max(0, Math.min(sidebarSwipe.width, -deltaX));
        mobileSidebar.style.transform = `translateX(-${offset}px)`;

        const progress = 1 - offset / sidebarSwipe.width;
        if (mobileSidebarBackdrop) {
            mobileSidebarBackdrop.style.opacity = String(Math.max(0, Math.min(1, progress)));
        }
    }, { passive: false });

    mobileSidebar?.addEventListener("touchend", () => {
        if (!sidebarSwipe) return;

        const wasDragging = sidebarSwipe.dragging;
        const currentOffset = Math.max(0,
            homeScreen.getBoundingClientRect().left - mobileSidebar.getBoundingClientRect().left);
        const shouldClose = wasDragging && currentOffset >= sidebarSwipe.width / 2;
        sidebarSwipe = null;

        if (wasDragging) {
            mobileSidebar.classList.remove("is-swipe-dragging");
            mobileSidebar.style.transform = "";
            if (mobileSidebarBackdrop) mobileSidebarBackdrop.style.opacity = "";
            setMobileSidebarOpen(shouldClose ? false : true);
        }
    }, { passive: true });

    mobileSidebar?.addEventListener("touchcancel", () => {
        if (!sidebarSwipe) return;
        const wasDragging = sidebarSwipe.dragging;
        sidebarSwipe = null;
        if (wasDragging) {
            mobileSidebar.classList.remove("is-swipe-dragging");
            mobileSidebar.style.transform = "";
            if (mobileSidebarBackdrop) mobileSidebarBackdrop.style.opacity = "";
            setMobileSidebarOpen(true);
        }
    }, { passive: true });

    // On mobile, tapping the sidebar brand closes the navigation drawer.
    document.querySelector(".home-logo")?.addEventListener("click", () => {
        if (window.matchMedia("(max-width: 760px)").matches) {
            setMobileSidebarOpen(false);
        }
    });

    const homeEditButton = document.getElementById("home-edit-button");
    const homeSearchInput = document.getElementById("home-search-input");
    const clearSearchBtn = document.getElementById("clear-search-btn");
    const homeCategorySelect = document.getElementById("home-category-select");
    const homeSortSelect = document.getElementById("home-sort-select");
    const homeCategoryDropdown = createStyledDropdown(
        homeCategorySelect,
        "category"
    );

    const homeSortDropdown = createStyledDropdown(
        homeSortSelect,
        "sort"
    );
    const homeProjectGrid = document.getElementById("home-project-grid");
    const homeViewToggleBtns = document.querySelectorAll(".home-view-toggle button");
    const homeTabs = document.querySelectorAll(".home-nav-option");
    const tabCountAll = document.getElementById("tab-count-all");
    const tabCountFav = document.getElementById("tab-count-fav");
    const sidebarProjectsCount = document.getElementById("sidebar-projects-count");

    // Sidebar Category & View Mode Controls
    const viewModeAllBtn = document.getElementById("view-mode-all");
    const viewModeCategoriesBtn = document.getElementById("view-mode-categories");
    const categoriesAlphabeticalList = document.getElementById("categories-alphabetical-list");
    const clearCategoryFilterBtn = document.getElementById("clear-category-filter");
    const snapToggleButton = document.getElementById("snap-toggle-button");

    // Project Manager Views
    const gallerySpaceToggle = document.getElementById("gallery-space-toggle-wrap");
    const galleryContent = document.getElementById("gallery-content");
    const GALLERY_SPACE_STORAGE_KEY = "iconMakerGallerySpace";
    // Official icons are kept in their own collection, separate from Private projects.
    // This is browser-local storage for now; shared publishing requires the backend step.
    const OFFICIAL_GALLERY_STORAGE_KEY = "iconMakerOfficialGalleryProjects";
    const OFFICIAL_GALLERY_RECOVERY_STORAGE_KEY = "iconMakerOfficialGalleryRecovery";
    let OFFICIAL_GALLERY_PROJECTS = [];
    let officialGalleryRecoveryRequired = false;
    const GALLERY_RECENT_STORAGE_KEY = "iconMakerGalleryRecent";
    let activeGallerySpace = "official";
    let restorePrivateSpaceAfterAuth = false;
    try {
        restorePrivateSpaceAfterAuth = localStorage.getItem(GALLERY_SPACE_STORAGE_KEY) === "private";
        activeGallerySpace = "official";
    } catch (storageError) {
        console.warn("Could not read the selected Gallery space; using Official temporarily:", storageError);
    }

    function getGalleryProjectKey(project, space = project?._gallerySpace || activeGallerySpace) {
        return `${space}:${String(project?.id ?? "")}`;
    }

    function readGalleryStorage(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            const value = JSON.parse(raw || "null");
            if (Array.isArray(value)) {
                if (key === OFFICIAL_GALLERY_STORAGE_KEY && value.some(project =>
                    !project || typeof project !== "object" || Array.isArray(project)
                )) {
                    throw new Error("Official Gallery storage contains an invalid project record.");
                }
                return value;
            }
            if (key === OFFICIAL_GALLERY_STORAGE_KEY && raw !== null) {
                throw new Error("Official Gallery storage does not contain a project array.");
            }
            return fallback;
        } catch (error) {
            if (key === OFFICIAL_GALLERY_STORAGE_KEY) {
                officialGalleryRecoveryRequired = true;
                try {
                    const raw = localStorage.getItem(OFFICIAL_GALLERY_STORAGE_KEY);
                    if (raw !== null) {
                        localStorage.setItem(OFFICIAL_GALLERY_RECOVERY_STORAGE_KEY, raw);
                    }
                } catch (recoveryError) {
                    console.error("Could not create an Official Gallery recovery copy; original storage was left untouched:", recoveryError);
                }
            }
            console.warn(`Could not read ${key}:`, error);
            return fallback;
        }
    }

    // Restore previously published browser-local icons before cloud loading.
    // Cloud records are merged afterward, so an empty backend cannot blank this library.
    OFFICIAL_GALLERY_PROJECTS = readGalleryStorage(OFFICIAL_GALLERY_STORAGE_KEY, [])
        .filter(project => project && typeof project === "object" && !Array.isArray(project))
        .map(project => ({ ...project, _gallerySpace: "official" }));

    function saveOfficialGalleryProjects() {
        console.warn("Official Library is read-only. Browser-side changes are not published.");
        return false;
    }

    // One-time migration for projects created before Official and Private were
    // separated. Only finished projects move; drafts always remain Private.
    // Same-name / same-ID conflicts stay Private so no project is overwritten.
    const PRIVATE_TO_OFFICIAL_MIGRATION_KEY = "iconMakerPrivateToOfficialMigrationV1";

    function migrateFinishedPrivateProjectsToOfficial() {
        if (projectStorageRecoveryRequired || officialGalleryRecoveryRequired) {
            console.warn("Gallery migration skipped because collection storage needs recovery.");
            return { moved: 0, conflicts: 0, skipped: true };
        }

        try {
            if (localStorage.getItem(PRIVATE_TO_OFFICIAL_MIGRATION_KEY) === "true") {
                return { moved: 0, conflicts: 0 };
            }
        } catch (error) {
            console.error("Could not read the Gallery migration marker:", error);
            return { moved: 0, conflicts: 0, skipped: true };
        }

        const privateProjects = Array.isArray(projectManager?.projects) ? projectManager.projects : [];
        const finished = privateProjects.filter(project => project?.status === "finished");
        const official = [...OFFICIAL_GALLERY_PROJECTS];
        const officialIds = new Set(official.map(project => String(project?.id || "")).filter(Boolean));
        const officialNames = new Set(official.map(project =>
            normalizeProjectName(project?.name)
        ).filter(Boolean));
        const privateIdsSeen = new Set();
        const movedProjectRefs = new Set();
        const movedProjects = [];
        let conflicts = 0;

        finished.forEach(project => {
            const originalId = String(project?.id || "");
            const name = normalizeProjectName(project?.name);

            if ((originalId && (privateIdsSeen.has(originalId) || officialIds.has(originalId))) ||
                (name && officialNames.has(name)) || !name) {
                conflicts++;
                if (originalId) privateIdsSeen.add(originalId);
                return;
            }

            const copy = { ...project };
            if (!originalId) copy.id = crypto.randomUUID();
            delete copy._gallerySpace;
            movedProjects.push(copy);
            movedProjectRefs.add(project);
            if (originalId) privateIdsSeen.add(originalId);
            officialIds.add(String(copy.id));
            officialNames.add(name);
        });

        if (!movedProjects.length) {
            if (!conflicts) {
                try { localStorage.setItem(PRIVATE_TO_OFFICIAL_MIGRATION_KEY, "true"); }
                catch (error) { console.error("Could not save Gallery migration marker:", error); }
            } else {
                console.warn("Gallery migration left conflicting or incomplete projects in Private.", conflicts);
            }
            return { moved: 0, conflicts };
        }

        const nextOfficial = [...official, ...movedProjects];
        const nextPrivate = privateProjects.filter(project => !movedProjectRefs.has(project));
        const activeProjectId = String(projectManager.activeProjectId || "");
        const activeProjectBeforeMigration = activeProjectId
            ? privateProjects.find(project => String(project?.id || "") === activeProjectId)
            : null;
        const nextManager = { ...projectManager, projects: nextPrivate };

        if (activeProjectBeforeMigration && movedProjectRefs.has(activeProjectBeforeMigration)) {
            let nextDraft = nextPrivate.find(project => project?.status !== "finished");
            if (!nextDraft) {
                nextDraft = createProject();
                nextPrivate.push(nextDraft);
            }
            nextManager.activeProjectId = nextDraft.id;
        }

        let previousOfficial = null;
        let previousPrivate = null;
        let previousMarker = null;
        let officialWriteSucceeded = false;
        let privateWriteSucceeded = false;
        let markerWriteSucceeded = false;
        try {
            previousOfficial = localStorage.getItem(OFFICIAL_GALLERY_STORAGE_KEY);
            previousPrivate = localStorage.getItem(PROJECTS_STORAGE_KEY);
            previousMarker = localStorage.getItem(PRIVATE_TO_OFFICIAL_MIGRATION_KEY);

            localStorage.setItem(OFFICIAL_GALLERY_STORAGE_KEY, JSON.stringify(nextOfficial));
            officialWriteSucceeded = true;
            localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(nextManager));
            privateWriteSucceeded = true;
            if (!conflicts) {
                localStorage.setItem(PRIVATE_TO_OFFICIAL_MIGRATION_KEY, "true");
                markerWriteSucceeded = true;
            }

            OFFICIAL_GALLERY_PROJECTS = nextOfficial;
            projectManager = nextManager;

            let recentChanged = false;
            galleryRecentItems = galleryRecentItems.map(item => {
                if (item?.space !== "private" ||
                    !movedProjects.some(project => String(project.id) === String(item.id))) return item;
                recentChanged = true;
                return { ...item, key: `official:${String(item.id)}`, space: "official" };
            });
            if (recentChanged) saveGalleryActivity();

            console.info(`Gallery migration: moved ${movedProjects.length} finished project(s); ${conflicts} conflict(s) left in Private.`);
            return { moved: movedProjects.length, conflicts };
        } catch (error) {
            const restoreStorageValue = (key, value) => {
                if (value === null) localStorage.removeItem(key);
                else localStorage.setItem(key, value);
            };
            try {
                if (officialWriteSucceeded) restoreStorageValue(OFFICIAL_GALLERY_STORAGE_KEY, previousOfficial);
                if (privateWriteSucceeded) restoreStorageValue(PROJECTS_STORAGE_KEY, previousPrivate);
                if (markerWriteSucceeded) restoreStorageValue(PRIVATE_TO_OFFICIAL_MIGRATION_KEY, previousMarker);
            } catch (rollbackError) {
                console.error("Gallery migration rollback was incomplete:", rollbackError);
                projectStorageRecoveryRequired = true;
                officialGalleryRecoveryRequired = true;
            }
            console.error("Could not complete Private-to-Official migration:", error);
            return { moved: 0, conflicts: finished.length, skipped: true };
        }
    }
    let galleryRecentItems = readGalleryStorage(GALLERY_RECENT_STORAGE_KEY, []);

    function saveGalleryActivity() {
        try {
            localStorage.setItem(GALLERY_RECENT_STORAGE_KEY, JSON.stringify(galleryRecentItems.slice(0, 200)));
        } catch (error) {
            console.warn("Could not save gallery activity:", error);
        }
    }

    function isGalleryProjectFavorite(project) {
        return Boolean(project?.favorite);
    }

    function setGalleryProjectFavorite(project, isFavorite) {
        if (!project) return;
        project.favorite = isFavorite;
        const space = project._gallerySpace || activeGallerySpace;
        if (space === "private") saveProjectManager();
        else saveOfficialGalleryProjects();
        invalidateIconLibraryIndex?.();
        updateProjectCounters();
        renderHomeProjects();
    }

    function recordGalleryProjectOpen(project) {
        const key = getGalleryProjectKey(project);
        galleryRecentItems = galleryRecentItems.filter(item => item.key !== key);
        galleryRecentItems.unshift({ key, space: project._gallerySpace || activeGallerySpace, id: String(project.id), openedAt: new Date().toISOString() });
        saveGalleryActivity();
    }

    function getAllGalleryProjects() {
        return [
            ...projectManager.projects.filter(project => project.status === "finished").map(project => {
                project._gallerySpace = "private";
                return project;
            }),
            ...OFFICIAL_GALLERY_PROJECTS.filter(project => project.status === "finished").map(project => {
                project._gallerySpace = "official";
                return project;
            })
        ];
    }

    function migrateLegacyGalleryFavorites() {
        let changed = false;
        projectManager.projects.filter(project => project.status === "finished" && project.favorite).forEach(project => {
            const key = getGalleryProjectKey(project, "private");
            if (!galleryFavoriteKeys.includes(key)) {
                galleryFavoriteKeys.push(key);
                changed = true;
            }
        });
        if (changed) saveGalleryActivity();
    }



    const sidebarOptions = document.querySelectorAll(".sidebar-option");
    const iconLibrarySearchInput = document.getElementById("icon-library-search-input");
    const iconLibrarySavedToggleButton = document.getElementById("icon-library-saved-toggle");
    const iconLibraryCategoryFilter = document.getElementById("icon-library-category-filter");
    const iconLibrarySourceFilter = document.getElementById("icon-library-source-filter");
    const iconLibrarySourceDropdown = createStyledDropdown(
        iconLibrarySourceFilter,
        "library-source"
    );
    const iconLibraryCategoryDropdown = createStyledDropdown(
        iconLibraryCategoryFilter,
        "library-category"
    );
    const iconLibraryResultsList = document.getElementById("icon-library-results-list");
    const iconLibraryDetails = document.getElementById("icon-library-details");
    const iconLibraryCount = document.getElementById("icon-library-count");
    const iconLibraryResultsCount = document.getElementById("icon-library-results-count");
    const iconLibraryCopyNamesButton = document.getElementById("icon-library-copy-names");
    const copyAvailableCategoriesButton = document.getElementById("copy-available-categories-btn");
    const iconLibraryCopyCategoryMetadataButton = document.getElementById("icon-library-copy-category-metadata");
    const iconLibraryProvideMetadataButton = document.getElementById("icon-library-provide-metadata");
    const homeViewSections = {
        gallery: document.getElementById("home-view-gallery"),
        "icon-library": document.getElementById("home-view-icon-library"),
        projects: document.getElementById("home-view-projects"),
        settings: document.getElementById("home-view-settings")
    };
    const managementTableContainer = document.getElementById("management-table-container");
    const managerNewIconBtn = document.getElementById("manager-new-icon-btn");
    const finishedProjectGrid = document.getElementById("finished-project-grid");
    const unfinishedProjectGrid = document.getElementById("unfinished-project-grid");
    const managerFinishedCount = document.getElementById("manager-finished-count");
    const managerUnfinishedCount = document.getElementById("manager-unfinished-count");

    // Global Customization Controls
    const globalIconColor = document.getElementById("global-icon-color");
    const globalColorValue = document.getElementById("global-color-value");
    const globalColorChip = document.getElementById("global-color-chip");
    const globalStrokeWidth = document.getElementById("global-stroke-width");
    const globalStrokeValue = document.getElementById("global-stroke-value");
    const globalIconSize = document.getElementById("global-icon-size");
    const globalSizeValue = document.getElementById("global-size-value");
    const resetGlobalCustomization = document.getElementById("reset-global-customization");

    // Appearance / Theme
    const themeToggle = document.getElementById("theme-toggle");
    const themeToggleKnob = themeToggle?.querySelector(".theme-toggle-knob");
    const accentSwatches = document.querySelectorAll(".accent-swatch[data-accent]");

    // Preview Details Drawer
    const projectDetails = document.getElementById("project-details");
    const projectDetailsClose = document.getElementById("project-details-close");
    const projectPreview = document.getElementById("project-preview");
    const projectPreviewImage = document.getElementById("project-preview-image");
    const projectName = document.getElementById("project-name");
    const projectSearchTerms = document.getElementById("project-search-terms");
    const projectCategoryBadge = document.getElementById("project-category-badge");
    const projectDateBadge = document.getElementById("project-date-badge");
    const projectFavoriteBtn = document.getElementById("project-favorite-btn");
    const previewStrokeWidth = document.getElementById("preview-stroke-width");
    const previewStrokeValue = document.getElementById("preview-stroke-value");
    const projectEditButton = document.getElementById("project-edit-button");
    const projectRemixButton = document.getElementById("project-remix-button");
    const projectDeleteButton = document.getElementById("project-delete-button");
    const projectMoreSearchButton = document.getElementById("project-more-search-button");
    const projectRelated = document.getElementById("project-related");
    const relatedProjectGrid = document.getElementById("related-project-grid");
    const relatedHeadingText = document.getElementById("related-heading-text");
    const relatedCount = document.getElementById("related-count");
    const relatedBackButton = document.getElementById("related-back-button");

    // Modals
    const finishModal = document.getElementById("finish-modal");
    const finishIconName = document.getElementById("finish-icon-name");
    const finishIconCategory = document.getElementById("finish-icon-category");
    const finishCancel = document.getElementById("finish-cancel");
    const finishConfirm = document.getElementById("finish-confirm");

    const deleteConfirmModal = document.getElementById("delete-confirm-modal");
    const deleteTargetProjectName = document.getElementById("delete-target-project-name");
    const deleteConfirmBtn = document.getElementById("delete-confirm-btn");
    const deleteCancelBtn = document.getElementById("delete-cancel-btn");

    const exportModal = document.getElementById("export-modal");
    const exportCancel = document.getElementById("export-cancel");
    const exportTabs = document.querySelectorAll(".export-tab");
    const exportOptions = document.querySelectorAll("#export-modal .export-option");
    const pngResolutionSection = document.getElementById("png-resolution-section");
    const resButtons = document.querySelectorAll(".res-btn");
    const exportDownloadBtn = document.getElementById("export-download-btn");

    const shortcutsModal = document.getElementById("shortcuts-modal");
    const shortcutsCloseBtn = document.getElementById("shortcuts-close-btn");

    // Context Menu & Toasts
    const canvasContextMenu = document.getElementById("canvas-context-menu");
    const toastContainer = document.getElementById("toast-container");
    const editorLayout = document.querySelector(".editor");
    const transformToolbar = document.getElementById("transform-toolbar");
    // Keep the transform toolbar in the workspace, directly below the canvas.
    const clearCustomAxisBtn = document.getElementById("clear-custom-axis-btn");

    // Settings View Controls

    const settingEndpointSnapping = document.getElementById("setting-endpoint-snapping");
    const settingSmartGuides = document.getElementById("setting-smart-guides");
    const settingCurveSnapping = document.getElementById("setting-curve-snapping");
    const settingDefaultCoordinates = document.getElementById("setting-default-coordinates");
    const settingDefaultGridHover = document.getElementById("setting-default-grid-hover");
    const settingDefaultGuidelines = document.getElementById("setting-default-guidelines");
    const settingsBackupBtn = document.getElementById("settings-backup-btn");
    const settingsImportBackupBtn = document.getElementById("settings-import-backup-btn");
    const settingsClearAllBtn = document.getElementById("settings-clear-all-btn");

    // ========================================================================
    // 2. STATE MANAGEMENT
    // ========================================================================
    let shapes = [];
    let connections = [];
    let pathDrawing = null;
    let selectedShape = null;
    let selectedShapes = [];

    let dragging = null;
    let draggingTool = null;
    let dropPreview = null;
    let copiedShapes = [];

    let isRestoringProject = false;
    let isCreatingShapeCopy = false;
    let activeHomeTab = "all"; // 'all' | 'recent' | 'favorites'
    let homeViewMode = "grid"; // 'grid' | 'list'
    let galleryViewCategory = "all"; // 'all' | 'categories'
    let selectedCategoryFilter = null;
    let selectedHomeProject = null;
    let projectToDelete = null;
    let officialEditSession = null;

    let artboardSize = 24; // 24 | 32
    let liveSymmetryH = false;
    let liveSymmetryV = false;
    let customMirrorAxes = []; // [{ id, x1, y1, x2, y2, active }]
    let isPlacingMirrorAxis = false;
    let mirrorAxisPlacementPoints = [];
    let selectedCustomAxisGroupId = null;
    let copiedCustomAxes = [];
    let customAxisDrag = null;

    let isMarqueeActive = false;
    let marqueeStart = null;

    let currentGridDisplayMode = "full"; // 'full' | 'keyframe' | 'clean'

    let zoomLevel = 1;
    let panX = 0;
    let panY = 0;
    const MIN_ZOOM = 1;
    const MAX_ZOOM = 4.8;
    const ZOOM_STEP = 0.25;

    const COPY_OFFSET = 0.8;
    const HISTORY_LIMIT = 50;
    let history = [];
    let historyIndex = -1;
    let historyBeforeAction = null;

    // Multi-project manager
    let projectManager = {
        activeProjectId: null,
        projects: []
    };
    // If stored project data cannot be read safely, block project writes.
    let projectStorageRecoveryRequired = false;

    // Color palettes for default shape creation
    const colorPalettes = {
        line: ["#60A5FA", "#22D3EE", "#818CF8", "#A78BFA"],
        curve: ["#E879F9", "#F472B6", "#C084FC", "#FB7185"],
        circle: ["#4ADE80", "#2DD4BF", "#A3E635", "#34D399"],
        ellipse: ["#38BDF8", "#0EA5E9", "#06B6D4", "#67E8F9"],
        rectangle: ["#FBBF24", "#FB923C", "#F97316", "#F87171"],
        path: ["#A78BFA", "#60A5FA", "#34D399", "#F472B6"]
    };

    const colorCounters = {
        line: 0,
        curve: 0,
        circle: 0,
        ellipse: 0,
        rectangle: 0,
        path: 0
    };

    function getNextColor(type) {
        const palette = colorPalettes[type] || colorPalettes.line;
        const index = colorCounters[type] % palette.length;
        colorCounters[type]++;
        return palette[index];
    }

    // Set of keys on shapes that are live DOM nodes (excluded from serialization)
    const shapeDOMKeys = new Set([
        "element",
        "strokeElement",
        "hoverBg",
        "guideBg",
        "guide",
        "hitLine",
        "hitPath",
        "hitArea",
        "horizontalGuide",
        "angleGuide",
        "alignedGuide",
        "perpendicularGuide",
        "handles",
        "handles",
        "helperGuides",
        "circumferenceGuide",
        "circumferenceGuide",
        "verticalGuide",
        "startRadialGuide",
        "endRadialGuide",
        "radiusLabel",
        "symmetryReflections"
    ]);
    const transformToolbarToggle = document.getElementById("transform-toolbar-toggle");

    transformToolbarToggle?.addEventListener("click", () => {
        const isOpen = transformToolbar.classList.toggle("open");

        transformToolbarToggle.setAttribute("aria-expanded", isOpen);
        transformToolbarToggle.setAttribute(
            "aria-label",
            isOpen ? "Close Transform & Alignment toolbar" : "Open Transform & Alignment toolbar"
        );
    });

    document.addEventListener("click", event => {
        if (
            !transformToolbar?.contains(event.target) &&
            !transformToolbarToggle?.contains(event.target)
        ) {
            transformToolbar.classList.remove("open");
            transformToolbarToggle?.setAttribute("aria-expanded", "false");
            transformToolbarToggle?.setAttribute(
                "aria-label",
                "Open Transform & Alignment toolbar"
            );
        }
    });

    // Setup Smart Alignment Guides in SVG
    const alignmentGuides = document.createElementNS(SVG_NS, "g");
    alignmentGuides.setAttribute("id", "alignment-guides");
    alignmentGuides.setAttribute("pointer-events", "none");

    const alignmentVertical = document.createElementNS(SVG_NS, "line");
    const alignmentHorizontal = document.createElementNS(SVG_NS, "line");

    [alignmentVertical, alignmentHorizontal].forEach(line => {
        line.setAttribute("stroke", "#38BDF8");
        line.setAttribute("stroke-width", "0.07");
        line.setAttribute("stroke-dasharray", "0.4 0.25");
        line.style.display = "none";
        alignmentGuides.appendChild(line);
    });

    workspace.appendChild(alignmentGuides);

    // ========================================================================
    // 3. TOAST NOTIFICATIONS & FEEDBACK
    // ========================================================================
    function showToast(message, type = "info") {
        if (!toastContainer) return;

        const toast = document.createElement("div");
        toast.className = `toast toast-${type}`;

        const icon = type === "success" ? "✓" : type === "error" ? "✕" : "✦";
        const iconNode = document.createElement("span");
        const messageNode = document.createElement("span");
        iconNode.className = "toast-icon";
        messageNode.className = "toast-message";
        iconNode.textContent = icon;
        messageNode.textContent = String(message ?? "");
        toast.append(iconNode, messageNode);

        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = "toastOut 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards";
            setTimeout(() => toast.remove(), 200);
        }, 2600);
    }

    function setSaveStatus(saved = true) {
        if (!saveStatusIndicator) return;
        saveStatusIndicator.textContent = saved ? "Saved" : "Unsaved";
        saveStatusIndicator.classList.toggle("saved", saved);
        saveStatusIndicator.classList.toggle("unsaved", !saved);
    }

    // ========================================================================
    // 4. APPEARANCE: THEME & ACCENT SYSTEM
    // ========================================================================
    function applyTheme(theme) {
        const isLight = theme === "light";

        document.body.classList.toggle("light-theme", isLight);

        themeToggleKnob.innerHTML = isLight
            ? '<img src="assets/icons/sun-fill.svg" alt="Sun">'
            : '<img src="assets/icons/moon-fill.svg" alt="Moon">';

        if (themeToggle) {
            themeToggle.setAttribute(
                "aria-label",
                isLight ? "Switch to dark theme" : "Switch to light theme"
            );
            themeToggle.setAttribute("aria-pressed", String(isLight));
        }

        // Update Global Preview default color with the theme
        if (globalIconColor) {
            globalIconColor.value = isLight ? "#000000" : "#FFFFFF";
        }

        // Refresh the global preview and its displayed values
        updateGlobalCustomizationState(false);

        try {
            localStorage.setItem(THEME_STORAGE_KEY, isLight ? "light" : "dark");
        } catch (error) {
            console.warn("Could not save theme preference:", error);
        }
    }
    // =====================================
    // ENDPOINT SNAP TOGGLE
    // =====================================

    let snapEnabled = true;

    function updateSnapButton() {
        if (!snapToggleButton) return;

        snapToggleButton.textContent = snapEnabled ? "Snap" : "Free";
        snapToggleButton.setAttribute("aria-pressed", String(snapEnabled));

        snapToggleButton.title = snapEnabled
            ? "Endpoint snapping ON (Alt + S)"
            : "Endpoint snapping OFF (Alt + S)";
    }

    function toggleSnapping() {
        snapEnabled = !snapEnabled;

        // Cancel any temporary snap during an active drag.
        if (!snapEnabled) {
            if (dragging) {
                dragging.snappedTo = null;
                dragging.sourceHandle = null;
            }

            hideSnapTarget();

            if (endpointSnapIndicator) {
                endpointSnapIndicator.style.display = "none";
            }
        }

        updateSnapButton();
    }

    snapToggleButton?.addEventListener("click", toggleSnapping);

    updateSnapButton();

    function applyAccentColor(color) {
        const normalizedColor = String(color || "").toLowerCase();
        const safeColor = ALLOWED_ACCENTS.includes(normalizedColor) ? normalizedColor : DEFAULT_ACCENT;

        document.body.setAttribute("data-accent", safeColor);
        // Choose readable tooltip text based on accent brightness.
        const hex = safeColor.replace("#", "");

        const r = parseInt(hex.substring(0, 2), 16) / 255;
        const g = parseInt(hex.substring(2, 4), 16) / 255;
        const b = parseInt(hex.substring(4, 6), 16) / 255;

        const linearize = value =>
            value <= 0.04045
                ? value / 12.92
                : Math.pow((value + 0.055) / 1.055, 2.4);

        const brightness =
            0.2126 * linearize(r) +
            0.7152 * linearize(g) +
            0.0722 * linearize(b);

        document.documentElement.style.setProperty(
            "--accent-contrast",
            brightness > 0.50 ? "#090a0f" : "#ffffff"
        );

        accentSwatches.forEach(swatch => {
            const isActive = swatch.dataset.accent.toLowerCase() === safeColor;
            swatch.classList.toggle("active", isActive);
            swatch.setAttribute("aria-pressed", String(isActive));
        });

        try {
            localStorage.setItem(ACCENT_STORAGE_KEY, safeColor);
        } catch (error) {
            console.warn("Could not save accent preference:", error);
        }
    }

    themeToggle?.addEventListener("click", () => {
        const isLight = document.body.classList.contains("light-theme");
        applyTheme(isLight ? "dark" : "light");
    });

    accentSwatches.forEach(swatch => {
        swatch.addEventListener("click", () => {
            applyAccentColor(swatch.dataset.accent);
        });
    });

    // Initialize Theme & Accent from Storage
    let savedTheme = "dark";
    let savedAccent = DEFAULT_ACCENT;
    try {
        savedTheme = localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
        savedAccent = localStorage.getItem(ACCENT_STORAGE_KEY) || DEFAULT_ACCENT;
    } catch (e) {
        console.warn("Storage access failed for theme:", e);
    }
    applyTheme(savedTheme);
    applyAccentColor(savedAccent);

    // ========================================================================
    // 5. GLOBAL ICON CUSTOMIZATION (LIVE PREVIEW IN GALLERY)
    // ========================================================================
    let activeGalleryStrokeStyle = "line";
    const galleryStyleNames = ["line","glyph","colored-outline","flat","gradient","duotone","isometric","doodle","rounded","sticker","three-d","animated","filled-outline","pixel","neon","glassmorphism"];
    const galleryStylePalette = ["#2563eb","#ec4899","#f59e0b","#8b5cf6","#14b8a6"];

    function applyGalleryStrokeStyleToElement(svg) {
        if (!svg) return;
        svg.dataset.galleryVisualStyle = activeGalleryStrokeStyle;
        svg.classList.toggle("gallery-style-animated", activeGalleryStrokeStyle === "animated");
        if (activeGalleryStrokeStyle === "gradient" && !svg.querySelector("#gallery-style-gradient")) {
            const defs = document.createElementNS(SVG_NS,"defs");
            defs.innerHTML = '<linearGradient id="gallery-style-gradient" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#ec4899"/></linearGradient>';
            svg.insertBefore(defs,svg.firstChild);
        } else if (activeGalleryStrokeStyle !== "gradient") svg.querySelector("#gallery-style-gradient")?.parentElement?.remove();
        [...svg.querySelectorAll("path,circle,ellipse,rect,line,polyline,polygon")].forEach((shape,i) => {
            const stroke=shape.getAttribute("stroke"), fill=shape.getAttribute("fill"), color=galleryStylePalette[i%galleryStylePalette.length];
            ["filter","stroke","fill","stroke-width","stroke-linecap","stroke-linejoin","stroke-dasharray","shape-rendering","fill-opacity","opacity"].forEach(p=>shape.style.removeProperty(p));
            const baseColor=globalIconColor?.value||(document.body.classList.contains("light-theme")?"#000000":"#ffffff");
            const baseWidth=Number(globalStrokeWidth?.value)||2;
            if(stroke&&stroke!=="none"){shape.style.setProperty("stroke",baseColor,"important");shape.style.setProperty("stroke-width",baseWidth+"px","important");}
            if(fill&&fill!=="none")shape.style.setProperty("fill",baseColor,"important");
            if(activeGalleryStrokeStyle==="line") return;
            if(activeGalleryStrokeStyle==="glyph"){shape.style.setProperty("fill","currentColor","important");if(stroke&&stroke!=="none")shape.style.setProperty("stroke","currentColor","important");}
            if(activeGalleryStrokeStyle==="colored-outline"&&stroke&&stroke!=="none")shape.style.setProperty("stroke",color,"important");
            if(activeGalleryStrokeStyle==="flat"){shape.style.setProperty("stroke","none","important");shape.style.setProperty("fill",color,"important");}
            if(activeGalleryStrokeStyle==="gradient"){shape.style.setProperty("stroke","none","important");shape.style.setProperty("fill","url(#gallery-style-gradient)","important");}
            if(activeGalleryStrokeStyle==="duotone"){shape.style.setProperty("fill",i%2?"#93c5fd":"#1d4ed8","important");shape.style.setProperty("stroke","#1e3a8a","important");shape.style.setProperty("opacity",i%2?".62":"1","important");}
            if(activeGalleryStrokeStyle==="isometric"){shape.style.setProperty("fill",i%2?"#93c5fd":"#3b82f6","important");shape.style.setProperty("stroke","#334155","important");}
            if(activeGalleryStrokeStyle==="doodle"||activeGalleryStrokeStyle==="rounded"){shape.style.setProperty("stroke-linecap","round","important");shape.style.setProperty("stroke-linejoin","round","important");if(activeGalleryStrokeStyle==="doodle")shape.style.setProperty("stroke-dasharray","2 .7","important");}
            if(activeGalleryStrokeStyle==="sticker"){shape.style.setProperty("stroke","#fff","important");shape.style.setProperty("stroke-width","3.5","important");shape.style.setProperty("filter","drop-shadow(0 2px 2px rgba(15,23,42,.28))","important");if(!fill||fill==="none")shape.style.setProperty("fill",color,"important");}
            if(activeGalleryStrokeStyle==="three-d"){shape.style.setProperty("fill",i%2?"#60a5fa":"#2563eb","important");shape.style.setProperty("stroke","#1e3a8a","important");shape.style.setProperty("filter","drop-shadow(2px 3px 1px rgba(15,23,42,.35))","important");}
            if(activeGalleryStrokeStyle==="filled-outline"){shape.style.setProperty("fill",i%2?"#fca5a5":"#60a5fa","important");shape.style.setProperty("stroke","#172554","important");}
            if(activeGalleryStrokeStyle==="pixel")shape.style.setProperty("shape-rendering","crispEdges","important");
            if(activeGalleryStrokeStyle==="neon"){shape.style.setProperty("fill","none","important");shape.style.setProperty("stroke","#22d3ee","important");shape.style.setProperty("filter","drop-shadow(0 0 3px #22d3ee) drop-shadow(0 0 5px #ec4899)","important");}
            if(activeGalleryStrokeStyle==="glassmorphism"){shape.style.setProperty("fill","#93c5fd","important");shape.style.setProperty("fill-opacity",".25","important");shape.style.setProperty("stroke","#fff","important");shape.style.setProperty("opacity",".8","important");}
        });
    }

    function applyGalleryStrokeStyleToSVG(markup) {
        if(!markup||activeGalleryStrokeStyle==="line"||activeGalleryStrokeStyle==="animated")return markup;
        const doc=new DOMParser().parseFromString(markup,"image/svg+xml"),root=doc.documentElement;
        if(!root||root.localName!=="svg"||doc.querySelector("parsererror"))throw new Error("Could not apply the selected gallery visual style.");
        if(activeGalleryStrokeStyle==="gradient"){const defs=doc.createElementNS(SVG_NS,"defs"),g=doc.createElementNS(SVG_NS,"linearGradient");g.setAttribute("id","gallery-style-gradient");g.setAttribute("x1","0%");g.setAttribute("y1","0%");g.setAttribute("x2","100%");g.setAttribute("y2","100%");[["0%","#3b82f6"],["100%","#ec4899"]].forEach(([o,c])=>{const stop=doc.createElementNS(SVG_NS,"stop");stop.setAttribute("offset",o);stop.setAttribute("stop-color",c);g.appendChild(stop);});defs.appendChild(g);root.insertBefore(defs,root.firstChild);}
        [...root.querySelectorAll("path,circle,ellipse,rect,line,polyline,polygon")].forEach((el,i)=>{const color=galleryStylePalette[i%galleryStylePalette.length],set=(k,v)=>el.setAttribute(k,v),fill=el.getAttribute("fill"),stroke=el.getAttribute("stroke");
            if(activeGalleryStrokeStyle==="glyph"){set("fill","#172033");if(stroke&&stroke!=="none")set("stroke","#172033");}
            if(activeGalleryStrokeStyle==="colored-outline"&&stroke&&stroke!=="none")set("stroke",color);
            if(activeGalleryStrokeStyle==="flat"){set("stroke","none");set("fill",color);}
            if(activeGalleryStrokeStyle==="gradient"){set("stroke","none");set("fill","url(#gallery-style-gradient)");}
            if(activeGalleryStrokeStyle==="duotone"){set("fill",i%2?"#93c5fd":"#1d4ed8");set("stroke","#1e3a8a");set("opacity",i%2?".62":"1");}
            if(activeGalleryStrokeStyle==="isometric"){set("fill",i%2?"#93c5fd":"#3b82f6");set("stroke","#334155");}
            if(["doodle","rounded"].includes(activeGalleryStrokeStyle)){set("stroke-linecap","round");set("stroke-linejoin","round");if(activeGalleryStrokeStyle==="doodle")set("stroke-dasharray","2 .7");}
            if(activeGalleryStrokeStyle==="sticker"){set("stroke","#fff");set("stroke-width","3.5");set("stroke-linejoin","round");if(!fill||fill==="none")set("fill",color);}
            if(activeGalleryStrokeStyle==="three-d"){set("fill",i%2?"#60a5fa":"#2563eb");set("stroke","#1e3a8a");}
            if(activeGalleryStrokeStyle==="filled-outline"){set("fill",i%2?"#fca5a5":"#60a5fa");set("stroke","#172554");}
            if(activeGalleryStrokeStyle==="pixel")set("shape-rendering","crispEdges");
            if(activeGalleryStrokeStyle==="neon"){set("fill","none");set("stroke","#22d3ee");}
            if(activeGalleryStrokeStyle==="glassmorphism"){set("fill","#93c5fd");set("fill-opacity",".25");set("stroke","#fff");set("opacity",".8");}
        });
        return new XMLSerializer().serializeToString(root);
    }

    const styleStudioButton=document.getElementById("style-studio-button"),styleStudioPanel=document.getElementById("style-studio-panel");
    const styleStudioChoices=document.querySelectorAll("[data-gallery-visual-style]");
    styleStudioButton?.addEventListener("click",()=>{const open=styleStudioPanel?.hidden===false;if(styleStudioPanel)styleStudioPanel.hidden=open;styleStudioButton.setAttribute("aria-expanded",String(!open));});
    styleStudioChoices.forEach(button=>button.addEventListener("click",()=>{const next=button.dataset.galleryVisualStyle;if(!galleryStyleNames.includes(next))return;activeGalleryStrokeStyle=next;styleStudioChoices.forEach(choice=>{const selected=choice===button;choice.classList.toggle("active",selected);choice.setAttribute("aria-pressed",String(selected));});updateGlobalCustomizationState(false);}));

    function updateGlobalCustomizationState(save = true) {
        const color = globalIconColor.value ||
            (document.body.classList.contains("light-theme") ? "#000000" : "#ffffff");
        const stroke = Number(globalStrokeWidth.value) || 2;
        const size = Number(globalIconSize.value) || 24;

        if (globalColorValue) globalColorValue.textContent = color.toUpperCase();
        if (globalStrokeValue) globalStrokeValue.textContent = `${stroke.toFixed(1)}px`;
        if (globalSizeValue) globalSizeValue.textContent = `${size}px`;
        if (globalColorChip) globalColorChip.style.backgroundColor = color;

        // Apply dynamically to document and gallery
        document.documentElement.style.setProperty("--global-icon-color", color);
        document.documentElement.style.setProperty("--global-stroke-width", `${stroke}px`);
        document.documentElement.style.setProperty("--global-icon-size", `${size}px`);

        const galleryColor =
            document.body.classList.contains("light-theme") &&
                color.toLowerCase() === "#000000"
                ? "rgb(48, 48, 48)"
                : color;
        const defaultColor = document.body.classList.contains("light-theme")
            ? "#000000"
            : "#ffffff";

        const isChanged = color.toLowerCase() !== defaultColor || stroke !== 2 || size !== 24;
        if (resetGlobalCustomization) {
            resetGlobalCustomization.disabled = !isChanged;
        }


        // Apply Global Preview settings to inline SVG thumbnails
        document.querySelectorAll(".home-project-preview svg").forEach(svg => {
            // Icon size
            svg.style.width = `${size}px`;
            svg.style.height = `${size}px`;

            // Icon stroke color and thickness

            svg.querySelectorAll("[stroke], [fill]").forEach(shape => {
                const originalStroke = shape.getAttribute("stroke");
                const originalFill = shape.getAttribute("fill");

                // Update stroke color and thickness
                if (originalStroke && originalStroke !== "none") {
                    shape.style.setProperty("stroke", galleryColor, "important");
                    shape.style.setProperty(
                        "stroke-width",
                        String(Number(stroke.toFixed(3))) + "px",
                        "important"
                    );
                }

                // Update visible fill without filling transparent shapes
                if (originalFill && originalFill !== "none") {
                    shape.style.setProperty("fill", galleryColor, "important");
                }
            });

            applyGalleryStrokeStyleToElement(svg);
        });

        // Keep the open preview drawer synced with global color and stroke width
        if (selectedHomeProject && projectPreviewImage) {
            if (previewStrokeWidth) {
                previewStrokeWidth.value = stroke;
            }

            if (previewStrokeValue) {
                previewStrokeValue.textContent = stroke.toFixed(1);
            }

            projectPreviewImage.src = getPreviewSVG(selectedHomeProject, stroke);
        }

        // Also support image-based thumbnails
        document.querySelectorAll(".home-project-preview img").forEach(img => {
            img.style.width = `${size}px`;
            img.style.height = `${size}px`;
        });


        if (save) {
            try {
                localStorage.setItem(CUSTOMIZATION_STORAGE_KEY, JSON.stringify({ color, stroke, size }));
            } catch (e) {
                console.warn("Could not save global customization:", e);
            }
        }
    }

    [globalIconColor, globalStrokeWidth, globalIconSize].forEach(input => {
        input?.addEventListener("input", () => updateGlobalCustomizationState(true));
    });

    resetGlobalCustomization?.addEventListener("click", () => {
        if (globalIconColor) {
            globalIconColor.value = document.body.classList.contains("light-theme")
                ? "#000000"
                : "#FFFFFF";
        }
        if (globalStrokeWidth) globalStrokeWidth.value = 2;
        if (globalIconSize) globalIconSize.value = 24;

        updateGlobalCustomizationState(true);

        resetGlobalCustomization.classList.remove("is-rotating");
        void resetGlobalCustomization.offsetWidth;
        resetGlobalCustomization.classList.add("is-rotating");

        showToast("Global preview reset to defaults", "info");
    });

    // Restore Global Customization
    try {
        const savedCustomization = localStorage.getItem(CUSTOMIZATION_STORAGE_KEY);
        if (savedCustomization) {
            const parsed = JSON.parse(savedCustomization);
            if (globalIconColor && parsed.color) globalIconColor.value = parsed.color;
            if (globalStrokeWidth && parsed.stroke) globalStrokeWidth.value = parsed.stroke;
            if (globalIconSize && parsed.size) globalIconSize.value = parsed.size;
        }
    } catch (e) {
        console.warn("Error restoring global customization:", e);
    }
    updateGlobalCustomizationState(false);

    // ========================================================================
    // 6. PROJECT SERIALIZATION & MULTI-PROJECT STORAGE
    // ========================================================================
    function getProjectData() {
        return {
            version: PROJECT_FORMAT_VERSION,
            savedAt: new Date().toISOString(),
            selectedShapeIndex: shapes.indexOf(selectedShape),
            settings: {
                showCoordinates: showCoordinatesCheckbox?.checked ?? false,
                showGridHighlight: gridHighlightToggle?.checked ?? false,
                pathStyle: pathStyleToggle?.checked ? "curve" : "straight"
            },
            connections: structuredClone(connections),
            customMirrorAxes: structuredClone(customMirrorAxes),
            shapes: shapes.map(shape => {
                const data = {};
                Object.keys(shape).forEach(key => {
                    if (!shapeDOMKeys.has(key)) {
                        data[key] = structuredClone(shape[key]);
                    }
                });
                return data;
            })
        };
    }


    // ========================================================================
    // ICON CATEGORY SYSTEM
    // ========================================================================

    const STANDARD_ICON_CATEGORIES = [
        "Buildings", "Geometry", "Animals", "Emotions", "Nature",
        "Transport", "Cuisine", "People", "Technology", "Apparel",
        "Household", "Tools", "Medical", "Sports", "Music",
        "Commerce", "Documents", "Interface", "Symbols", "Time",
        "Travel", "Education", "Security", "Entertainment", "Emoji"
    ];

    const CUSTOM_CATEGORIES_STORAGE_KEY = "iconMakerCustomCategories";
    const CATEGORY_MIGRATION_KEY = "iconMakerCategoryMigrationV1";

    // Icon Maker Pro's own category vocabulary. These rules are independent
    // of any third-party icon library taxonomy.
    const ICON_CATEGORY_KEYWORDS = {
        "Buildings": [
            "building", "house", "home", "hospital", "clinic", "fire-station",
            "hotel", "shop", "store", "school", "university", "office",
            "factory", "church", "mosque", "temple", "castle", "warehouse",
            "bank", "restaurant", "cafe", "museum", "library", "police-station",
            "post-office", "airport", "stadium", "barn", "shelter"
        ],
        "Geometry": [
            "circle", "square", "triangle", "rectangle", "hexagon", "polygon",
            "pentagon", "octagon", "diamond", "star", "oval", "ellipse",
            "line", "curve", "arc", "spiral", "shape", "shapes", "dot"
        ],
        "Animals": [
            "cat", "dog", "bird", "fish", "paw", "rabbit", "bug", "butterfly",
            "turtle", "horse", "fox", "wolf", "lion", "bear", "elephant",
            "snake", "frog", "whale", "dolphin", "bee", "spider"
        ],
        "Emotions": [
            "smile", "smiley", "frown", "laugh", "angry", "heart-eyes",
            "meh", "sad", "happy", "cry", "confused", "surprised",
            "worried", "grin", "expression", "face"
        ],
        "Nature": [
            "tree", "flower", "leaf", "plant", "forest", "mountain", "earth",
            "globe", "seedling", "ocean", "wave", "beach", "rock", "cactus",
            "mushroom", "nature", "environment", "recycle", "solar", "wind"
        ],
        "Transport": [
            "car", "bus", "train", "truck", "bicycle", "bike", "plane",
            "airplane", "ship", "boat", "taxi", "motorcycle", "scooter",
            "subway", "tram", "helicopter", "rocket", "ambulance", "fire-engine"
        ],
        "Cuisine": [
            "food", "coffee", "cup", "pizza", "burger", "cake", "apple",
            "carrot", "bread", "cheese", "egg", "fish", "fork", "knife",
            "spoon", "utensils", "restaurant", "drink", "bottle", "beer",
            "wine", "tea", "milk", "ice-cream", "cookie", "cooking"
        ],
        "People": [
            "user", "users", "people", "person", "man", "woman", "child",
            "baby", "group", "team", "avatar", "profile", "family", "worker",
            "doctor", "teacher", "police", "firefighter", "chef", "athlete"
        ],
        "Technology": [
            "computer", "monitor", "laptop", "desktop", "tablet", "smartphone",
            "mobile", "keyboard", "mouse", "printer", "server", "database",
            "terminal", "code", "git", "binary", "chip", "cpu", "hardware",
            "wifi", "bluetooth", "network", "router", "antenna", "usb"
        ],
        "Apparel": [
            "shirt", "clothing", "shoe", "sneaker", "hat", "cap", "bag",
            "backpack", "coat", "jacket", "dress", "pants", "sock", "glove",
            "scarf", "tie", "watch", "glasses", "ring", "jewelry"
        ],
        "Household": [
            "sofa", "couch", "bed", "lamp", "door", "window", "refrigerator",
            "fridge", "chair", "table", "desk", "cabinet", "shelf", "mirror",
            "bath", "shower", "toilet", "washing-machine", "home-appliance"
        ],
        "Tools": [
            "tool", "wrench", "hammer", "screwdriver", "scissors", "settings",
            "sliders", "cog", "gear", "ruler", "tape-measure", "drill",
            "saw", "pliers", "paintbrush", "brush", "pencil", "pen-tool"
        ],
        "Medical": [
            "medical", "health", "hospital", "pill", "medicine", "stethoscope",
            "syringe", "thermometer", "bandage", "heart-pulse", "tooth",
            "dental", "first-aid", "wheelchair", "crutch", "ambulance"
        ],
        "Sports": [
            "football", "basketball", "soccer", "tennis", "trophy", "medal",
            "volleyball", "baseball", "golf", "racket", "gym", "fitness",
            "swim", "skateboard", "cycling", "sport"
        ],
        "Music": [
            "music", "audio", "volume", "speaker", "headphones", "guitar",
            "piano", "drum", "microphone", "mic", "musical-note", "radio",
            "violin", "trumpet", "saxophone", "disc"
        ],
        "Commerce": [
            "wallet", "money", "cash", "coin", "bank", "credit-card",
            "dollar", "currency", "receipt", "bitcoin", "piggy-bank",
            "cart", "shopping", "basket", "barcode", "package", "tag",
            "payment", "invoice", "sale", "store"
        ],
        "Documents": [
            "file", "folder", "document", "clipboard", "archive",
            "attachment", "paperclip", "notebook", "book", "paper",
            "certificate", "report", "contract", "copy", "paste"
        ],
        "Interface": [
            "arrow", "chevron", "move", "undo", "redo", "corner", "rotate",
            "refresh", "repeat", "reply", "cursor", "pointer", "click",
            "hand", "select", "layout", "columns", "rows", "grid", "panel",
            "sidebar", "align", "gallery", "table", "menu", "search",
            "filter", "sort", "plus", "minus", "close", "check", "x"
        ],
        "Symbols": [
            "symbol", "plus", "minus", "divide", "multiply", "equals",
            "percent", "infinity", "sigma", "pi", "sqrt", "hash",
            "hashtag", "at-sign", "copyright", "trademark", "warning",
            "prohibit", "info", "question", "check", "cross"
        ],
        "Time": [
            "clock", "calendar", "timer", "hourglass", "watch", "history",
            "stopwatch", "date", "alarm", "schedule", "sunrise", "sunset"
        ],
        "Travel": [
            "suitcase", "luggage", "passport", "ticket", "hotel", "tent",
            "backpack", "map", "map-pin", "location", "compass",
            "navigation", "landmark", "signpost", "destination"
        ],
        "Education": [
            "school", "university", "graduation", "book", "library",
            "pencil", "notebook", "teacher", "student", "chalkboard",
            "flask", "atom", "microscope", "telescope", "dna", "molecule"
        ],
        "Security": [
            "shield", "lock", "unlock", "security", "safe", "fingerprint",
            "scan-face", "key", "password", "privacy", "verified"
        ],
        "Entertainment": [
            "gamepad", "game", "joystick", "dice", "chess", "controller",
            "puzzle", "film", "video", "clapperboard", "ticket", "party",
            "confetti", "theater", "movie"
        ],
        "Emoji": [
            "emoji", "smile", "smiley", "frown", "laugh", "angry",
            "heart-eyes", "meh", "poop", "ghost", "skull", "face"
        ]
    };

    // Keep Uncategorized exclusive: it represents the absence of every real category.
    // This shared normalizer is used by Gallery, Icon Library, editors and migrations.
    function normalizeCategoryList(values) {
        const items = Array.isArray(values) ? values : (values == null ? [] : [values]);
        const unique = [];
        const seen = new Set();

        items.forEach(value => {
            const category = String(value ?? "").trim();
            if (!category) return;
            const key = category.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            unique.push(category);
        });

        const assigned = unique.filter(category => category.toLowerCase() !== "uncategorized");
        return assigned.length ? assigned : (unique.length ? ["Uncategorized"] : []);
    }

    const LEGACY_CATEGORY_MAP = {
        "Accessibility": ["People"], "Accounts & access": ["People", "Security"],
        "Arrows": ["Interface"], "Charts": ["Commerce"], "Communication": ["Interface"],
        "Connectivity": ["Technology"], "Coding & development": ["Technology"],
        "Devices": ["Technology"], "Design": ["Geometry"], "File icons": ["Documents"],
        "Finance": ["Commerce"], "Food & beverage": ["Cuisine"], "Gaming": ["Entertainment"],
        "Home": ["Household", "Buildings"], "Layout": ["Interface"],
        "Letters & digits": ["Symbols"], "Mail": ["Interface", "Documents"],
        "Mathematics": ["Geometry", "Symbols"], "Multimedia": ["Music", "Entertainment"],
        "Navigation & places": ["Travel"], "Notifications": ["Interface", "Symbols"],
        "Photography": ["Technology"], "Science": ["Education"], "Seasons": ["Nature"],
        "Shapes": ["Geometry"], "Shopping": ["Commerce"], "Social": ["People", "Emotions"],
        "Sustainability": ["Nature"], "Text formatting": ["Interface"],
        "Time & calendar": ["Time"], "Transportation": ["Transport"],
        "Weather": ["Nature"], "Food & drink": ["Cuisine"],
        "Audio & music": ["Music"], "Business": ["Commerce"],
        "Files": ["Documents"], "Health": ["Medical"], "Maps & travel": ["Travel"],
        "Media": ["Entertainment"], "Actions": ["Interface"], "Status": ["Symbols"],
        "Feedback": ["Interface", "Emotions"], "Creativity": ["Geometry", "Entertainment"],
        "Navigation": ["Interface", "Travel"], "Characters": ["People", "Emotions"],
        "Animation": ["Entertainment"], "Productivity": ["Tools", "Documents"],
        "Effects": ["Symbols"], "General": [], "Uncategorized": []
    };

    function migrateCategoryList(values) {
        const input = Array.isArray(values) ? values : (values == null ? [] : [values]);
        const output = [];
        input.forEach(value => {
            const name = String(value ?? "").trim();
            if (!name || name.toLowerCase() === "uncategorized") return;

            const legacyEntry = Object.entries(LEGACY_CATEGORY_MAP)
                .find(([legacyName]) => legacyName.toLowerCase() === name.toLowerCase());
            const standardName = STANDARD_ICON_CATEGORIES.find(
                category => category.toLowerCase() === name.toLowerCase()
            );
            // Unknown/retired category names are intentionally discarded. They
            // must never reappear as unofficial categories after migration.
            const mapped = legacyEntry ? legacyEntry[1] : (standardName ? [standardName] : []);
            mapped.forEach(category => {
                if (STANDARD_ICON_CATEGORIES.includes(category) &&
                    !output.includes(category)) output.push(category);
            });
        });
        return output.length ? output : ["Uncategorized"];
    }

   // Automatically detect all matching categories from an icon's name.
function detectIconCategories(iconName) {
    const name = (iconName || "").toLowerCase()
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!name) return ["Uncategorized"];

    const searchableName = " " + name + " ";
    const matches = new Set();

    for (const [category, keywords] of Object.entries(ICON_CATEGORY_KEYWORDS)) {
        for (const keyword of keywords) {
            const normalizedKeyword = keyword.toLowerCase()
                .replace(/[_-]+/g, " ")
                .replace(/\s+/g, " ")
                .trim();

            // Match complete words/phrases, not accidental substrings.
            if (searchableName.includes(" " + normalizedKeyword + " ")) {
                matches.add(category);
            }
        }
    }

    return matches.size ? [...matches] : ["Uncategorized"];
}

    // Provided metadata is authoritative, followed by manual assignments and keyword fallback.
    function getProjectCategories(project) {
        if (!project) return ["Uncategorized"];
        const provided = getIconLibraryUserMetadata("private")[normalizeLibraryIconName(project.name || "")];
        if (Array.isArray(provided?.categories) && provided.categories.length)
            return migrateCategoryList(provided.categories);
        if (Array.isArray(project.manualCategories) && project.manualCategories.length)
            return normalizeCategoryList(project.manualCategories);
        if (Array.isArray(project.autoCategories) && project.autoCategories.length)
            return normalizeCategoryList(project.autoCategories);
        return normalizeCategoryList(detectIconCategories(project.name || ""));
    }

    function setProjectManualCategories(project, categories) {
        const cleaned = normalizeCategoryList(categories);
        if (!cleaned.length) return false;
        project.manualCategories = cleaned;
        project.categories = [...cleaned];
        project.categorySource = "manual";
        project.category = cleaned[0];
        return true;
    }

    // Automatic categories are generated only by the local keyword classifier.
    // AI-generated category data is intentionally ignored.
    function refreshProjectAutomaticCategories(project) {
        if (!project) return;
        project.autoCategories = normalizeCategoryList(
            detectIconCategories(project.name || "")
        );
        delete project.aiCategoriesVersion;
        if (Array.isArray(project.manualCategories) && project.manualCategories.length) {
            project.manualCategories = normalizeCategoryList(project.manualCategories);
            project.categories = [...project.manualCategories];
            project.categorySource = "manual";
            project.category = project.manualCategories[0] || "Uncategorized";
        } else {
            project.categories = [...project.autoCategories];
            project.categorySource = "automatic";
            project.category = project.autoCategories[0] || "Uncategorized";
        }
    }

    // Icon Maker Pro currently uses one fixed, shared category vocabulary.
    // Retired custom categories are cleared during startup migration below.
    function getCustomCategories() {
        return [];
    }

    function getAllIconCategories() {
        return [...STANDARD_ICON_CATEGORIES, "Uncategorized"];
    }

    function saveCustomCategory(categoryName) {
        // Custom categories are disabled while the app uses its fixed 25-category taxonomy.
        return false;
    }

   function populateFinishCategories(selectedCategories = ["Uncategorized"]) {
    if (!finishIconCategory) return;

    const selected = Array.isArray(selectedCategories)
        ? selectedCategories
        : [selectedCategories];

    finishIconCategory.innerHTML = "";

    getAllIconCategories().forEach(category => {
        const label = document.createElement("label");
        label.className = "finish-category-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = category;
        checkbox.checked = selected.includes(category);

        const text = document.createElement("span");
        text.textContent = category;

        label.append(checkbox, text);
        finishIconCategory.appendChild(label);
    });
}

function getSelectedFinishCategories() {
    return Array.from(
        finishIconCategory?.querySelectorAll('input[type="checkbox"]:checked') || []
    ).map(checkbox => checkbox.value);
}



    function createProject(data = null) {
        return {
            id: crypto.randomUUID(),
            name: "Untitled project",
            status: "unfinished",
            category: "General",
            favorite: false,
            createdAt: new Date().toISOString(),
            savedAt: new Date().toISOString(),
            data: data || null
        };
    }

    // Finished icon names must be unique within their own Gallery space.
    // Official and Private may each contain one icon with the same name.
    // Drafts may share the default "Untitled project" name until finished.
    function normalizeProjectName(name) {
        return String(name || "").normalize("NFKC").trim().toLowerCase()
            .replace(/[\\s_-]+/g, " ");
    }

    function findDuplicateFinishedIconName(name, ignoreProjectId = null, space = "private") {
        const normalized = normalizeProjectName(name);
        if (!normalized) return null;
        const sourceProjects = space === "official"
            ? OFFICIAL_GALLERY_PROJECTS
            : projectManager.projects;
        return sourceProjects.find(project =>
            project.status === "finished" &&
            project.id !== ignoreProjectId &&
            normalizeProjectName(project.name) === normalized
        ) || null;
    }

    function mergeImportedProjects(importedProjects, requestedActiveId = null) {
        const seenNames = new Set(projectManager.projects
            .filter(project => project.status === "finished")
            .map(project => normalizeProjectName(project.name)).filter(Boolean));
        const seenIds = new Set(projectManager.projects.map(project => project.id));
        const added = [];
        let skippedDuplicateNames = 0;
        let skippedDuplicateIds = 0;

        importedProjects.forEach(project => {
            if (!project || typeof project !== "object" || Array.isArray(project)) return;
            if (project.id && seenIds.has(project.id)) {
                skippedDuplicateIds++;
                return;
            }
            if (project.status === "finished") {
                const name = normalizeProjectName(project.name);
                if (!name || seenNames.has(name)) {
                    skippedDuplicateNames++;
                    return;
                }
                seenNames.add(name);
            }
            const imported = { ...project };
            if (!imported.id) imported.id = crypto.randomUUID();
            seenIds.add(imported.id);
            projectManager.projects.push(imported);
            added.push(imported);
        });

        if (added.length) {
            const requestedActive = added.find(project => project.id === requestedActiveId);
            projectManager.activeProjectId = (requestedActive || added[0]).id;
        }
        return { added, skippedDuplicateNames, skippedDuplicateIds };
    }

    // Official backup data is restored only into Official Gallery. It never
    // enters the Private project manager or changes the active editing project.
    function mergeImportedOfficialProjects(importedProjects, allowRecoveryWrite = false) {
        const seenNames = new Set(OFFICIAL_GALLERY_PROJECTS
            .filter(project => project?.status === "finished")
            .map(project => normalizeProjectName(project.name)).filter(Boolean));
        const seenIds = new Set(OFFICIAL_GALLERY_PROJECTS.map(project => String(project?.id || "")).filter(Boolean));
        const added = [];
        let skippedDuplicateNames = 0;
        let skippedDuplicateIds = 0;

        (Array.isArray(importedProjects) ? importedProjects : []).forEach(project => {
            if (!project || typeof project !== "object" || Array.isArray(project) || project.status !== "finished") return;
            if (project.id && seenIds.has(String(project.id))) {
                skippedDuplicateIds++;
                return;
            }
            const name = normalizeProjectName(project.name);
            if (!name || seenNames.has(name)) {
                skippedDuplicateNames++;
                return;
            }
            const imported = { ...project };
            if (!imported.id) imported.id = crypto.randomUUID();
            delete imported._gallerySpace;
            seenIds.add(String(imported.id));
            seenNames.add(name);
            OFFICIAL_GALLERY_PROJECTS.push(imported);
            added.push(imported);
        });

        const shouldPersist = added.length > 0 ||
            (allowRecoveryWrite && Array.isArray(importedProjects));
        const saved = shouldPersist ? saveOfficialGalleryProjects(allowRecoveryWrite) : true;
        return { added, skippedDuplicateNames, skippedDuplicateIds, saved, persisted: shouldPersist && saved };
    }


    function preserveProjectStorageForRecovery() {
        projectStorageRecoveryRequired = true;
        try {
            const savedProjects = localStorage.getItem(PROJECTS_STORAGE_KEY);
            const legacyProject = localStorage.getItem(PROJECT_STORAGE_KEY);
            if (savedProjects !== null) localStorage.setItem(PROJECTS_RECOVERY_STORAGE_KEY, savedProjects);
            if (legacyProject !== null) localStorage.setItem(LEGACY_PROJECT_RECOVERY_STORAGE_KEY, legacyProject);
        } catch (recoveryError) {
            console.error("Could not create an additional project recovery copy; original storage was left untouched:", recoveryError);
        }
    }

    function loadProjectManager() {
        try {
            const savedManager = localStorage.getItem(PROJECTS_STORAGE_KEY);
            if (savedManager !== null) {
                const parsedManager = JSON.parse(savedManager);
                if (!parsedManager || typeof parsedManager !== "object" ||
                    Array.isArray(parsedManager) || !Array.isArray(parsedManager.projects)) {
                    throw new Error("Saved project manager has an invalid structure.");
                }
                projectManager = parsedManager;
            } else {
                // Migrate the legacy single-project save without deleting its source.
                const oldSave = localStorage.getItem(PROJECT_STORAGE_KEY);
                const firstProject = createProject(oldSave ? JSON.parse(oldSave) : null);
                projectManager = { activeProjectId: firstProject.id, projects: [firstProject] };
            }

            // Repair missing/duplicate IDs without dropping any valid project.
            const seenProjectIds = new Set();
            projectManager.projects.forEach(project => {
                if (!project || typeof project !== "object" || Array.isArray(project)) {
                    throw new Error("Saved project list contains an invalid project record.");
                }
                let id = String(project.id || "");
                if (!id || seenProjectIds.has(id)) {
                    id = crypto.randomUUID();
                    project.id = id;
                } else if (typeof project.id !== "string") {
                    project.id = id;
                }
                seenProjectIds.add(id);
            });

            projectManager.projects.forEach(project => {
                if (Array.isArray(project.manualCategories) && project.manualCategories.length)
                    project.manualCategories = migrateCategoryList(project.manualCategories);
                if (Array.isArray(project.autoCategories) && project.autoCategories.length)
                    project.autoCategories = migrateCategoryList(project.autoCategories);
                if (Array.isArray(project.categories) && project.categories.length)
                    project.categories = migrateCategoryList(project.categories);
                if (project.category && project.category !== "General")
                    project.category = migrateCategoryList([project.category])[0] || "Uncategorized";

                if (Array.isArray(project.manualCategories) && project.manualCategories.length)
                    project.manualCategories = normalizeCategoryList(project.manualCategories);
                if (Array.isArray(project.autoCategories) && project.autoCategories.length)
                    project.autoCategories = normalizeCategoryList(project.autoCategories);
                if (Array.isArray(project.categories) && project.categories.length)
                    project.categories = normalizeCategoryList(project.categories);
                if (project.status !== "finished") return;

                if (!Array.isArray(project.manualCategories) || !project.manualCategories.length) {
                    if (project.categorySource !== "ai" && Number(project.aiCategoriesVersion) < 6 &&
                        Array.isArray(project.categories) && project.categories.length) {
                        project.manualCategories = [...new Set(project.categories.filter(Boolean))];
                    } else if ((!Array.isArray(project.autoCategories) || !project.autoCategories.length) &&
                               project.category && project.category !== "General" &&
                               project.category !== "Uncategorized") {
                        project.manualCategories = [project.category];
                    }
                }

                delete project.aiCategoriesVersion;
                if (project.categorySource === "ai") project.categorySource = "automatic";
                refreshProjectAutomaticCategories(project);
                if (project.manualCategories?.length) {
                    project.categories = [...project.manualCategories];
                    project.categorySource = "manual";
                    project.category = project.manualCategories[0];
                }
            });

            if (!projectManager.projects.length) {
                const firstProject = createProject();
                projectManager.projects.push(firstProject);
                projectManager.activeProjectId = firstProject.id;
            } else if (!projectManager.projects.some(project =>
                String(project.id) === String(projectManager.activeProjectId || "")
            )) {
                const nextProject = projectManager.projects.find(project => project.status !== "finished")
                    || projectManager.projects[0];
                projectManager.activeProjectId = nextProject.id;
            }

            try {
                localStorage.setItem(CATEGORY_MIGRATION_KEY, "true");
            } catch (markerError) {
                console.warn("Could not update the optional category migration marker:", markerError);
            }
            saveProjectManager();
        } catch (error) {
            console.error("Could not safely load projects; existing saved data has been preserved:", error);
            preserveProjectStorageForRecovery();

            // If the old single-project save is still readable, load it as a
            // temporary read-only fallback while keeping the damaged manager intact.
            projectManager = { activeProjectId: null, projects: [] };
            try {
                const legacyRaw = localStorage.getItem(PROJECT_STORAGE_KEY);
                if (legacyRaw !== null) {
                    const legacyData = JSON.parse(legacyRaw);
                    if (legacyData && typeof legacyData === "object" &&
                        !Array.isArray(legacyData) && Array.isArray(legacyData.shapes)) {
                        const fallbackProject = createProject(legacyData);
                        projectManager = {
                            activeProjectId: fallbackProject.id,
                            projects: [fallbackProject]
                        };
                    }
                }
            } catch (fallbackError) {
                console.warn("The legacy project fallback was not readable:", fallbackError);
            }
            setSaveStatus(false);
            showToast("Saved project data needs recovery. Existing data was preserved and protected from overwriting.", "error");
        }
    }


    function saveProjectManager(allowRecoveryWrite = false) {
        // Official editing uses a temporary in-memory project. Never send that
        // working copy to the user's Private Library or local project manager.
        if (officialEditSession) {
            const working = projectManager.projects.find(project =>
                String(project.id) === String(officialEditSession.workingProject.id)
            );
            if (working) {
                working.data = getProjectData();
                working.savedAt = new Date().toISOString();
                if (working.status === "finished") {
                    working.thumbnail = generateSVG(working.finishStrokeColor === "white" ? "white" : "original");
                }
                officialEditSession.workingProject = working;
            }
            setSaveStatus(true);
            return true;
        }
        if (projectStorageRecoveryRequired && !allowRecoveryWrite) {
            setSaveStatus(false);
            console.warn("Project save blocked until the existing saved data is recovered.");
            return false;
        }
        const cloudSession = window.IconMakerSupabase?.getSession?.();
        if (cloudSession?.user?.id) {
            try { localStorage.setItem(`iconMakerProjectsCloudCache:${cloudSession.user.id}`, JSON.stringify(projectManager)); }
            catch (cacheError) { console.warn("Could not update account project cache:", cacheError); }
            window.IconMakerSupabase.savePrivateProjects(projectManager.projects).catch(error => {
                console.error("Private cloud sync failed:", error);
                showToast("Cloud sync failed. Your account cache is preserved.", "error");
            });
        } else {
            try {
                localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projectManager));
            } catch (error) {
                setSaveStatus(false);
                console.error("Could not save projects:", error);
                showToast("Failed to save to local storage. Previous saved data was kept.", "error");
                return false;
            }
        }

        setSaveStatus(true);
        try {
            updateProjectCounters();
            invalidateIconLibraryIndex();
        } catch (uiError) {
            console.warn("Projects were saved, but the UI refresh failed:", uiError);
        }
        return true;
    }


    function getActiveProject() {
        return projectManager.projects.find(
            project => project.id === projectManager.activeProjectId
        ) || null;
    }



    function saveProjectToBrowser() {
        if (isRestoringProject || (projectStorageRecoveryRequired && !officialEditSession)) return false;

        try {
            let activeProject = projectManager.projects.find(p => p.id === projectManager.activeProjectId);
            if (!activeProject) {
                activeProject = createProject();
                projectManager.projects.push(activeProject);
                projectManager.activeProjectId = activeProject.id;
            }

            activeProject.data = getProjectData();
            activeProject.savedAt = new Date().toISOString();

            if (activeProject.status === "finished") {
                activeProject.thumbnail = generateSVG(
                    activeProject.finishStrokeColor === "white" ? "white" : "original"
                );
            }

            return saveProjectManager();
        } catch (error) {
            setSaveStatus(false);
            console.error("Could not autosave project:", error);
            return false;
        }
    }

    function updateActiveProjectNameDisplay() {
        const activeProject = projectManager.projects.find(p => p.id === projectManager.activeProjectId);
        if (activeProjectNameLabel) {
            activeProjectNameLabel.textContent = activeProject?.name || "Untitled project";
        }
    }

    function updateProjectCounters() {
        const activeFinishedCount = (activeGallerySpace === "official" ? OFFICIAL_GALLERY_PROJECTS : projectManager.projects)
            .filter(project => project.status === "finished").length;
        const favCount = (activeGallerySpace === "official" ? OFFICIAL_GALLERY_PROJECTS : projectManager.projects)
            .filter(project => project.status === "finished" && project.favorite).length;

        if (tabCountAll) tabCountAll.textContent = activeFinishedCount;
        if (tabCountFav) tabCountFav.textContent = favCount;
        if (sidebarProjectsCount) {
            sidebarProjectsCount.textContent = (activeGallerySpace === "official"
                ? OFFICIAL_GALLERY_PROJECTS
                : projectManager.projects).length;
        }
    }

    function createNewProject() {
        saveProjectToBrowser();

        const newProject = createProject({
            version: PROJECT_FORMAT_VERSION,
            savedAt: new Date().toISOString(),
            selectedShapeIndex: -1,
            settings: {
                showCoordinates: false,
                showGridHighlight: false,
                pathStyle: "straight"
            },
            shapes: []
        });

        projectManager.projects.push(newProject);
        projectManager.activeProjectId = newProject.id;
        saveProjectManager();

        restoreProjectFromBrowser();
        resetProjectHistory();
        renderUnfinishedProjects();
        updateActiveProjectNameDisplay();

        showToast("New icon project started", "info");
    }

    function switchProject(projectId, saveCurrent = true) {
        const target = projectManager.projects.find(p => p.id === projectId);
        if (!target) return false;

        if (saveCurrent) {
            saveProjectToBrowser();
        }
        projectManager.activeProjectId = projectId;
        saveProjectManager();

        const restored = restoreProjectFromBrowser();
        if (!restored) {
            console.error("Failed restoring project:", target);
            return false;
        }

        resetProjectHistory();
        renderUnfinishedProjects();
        updateActiveProjectNameDisplay();

        showToast(`Loaded "${target.name}"`, "info");
        return true;
    }

    function downloadProjectFile() {
        try {
            const exportData = {
                exportedAt: new Date().toISOString(),
                version: PROJECT_FORMAT_VERSION,
                projectManager: projectManager,
                officialGalleryProjects: OFFICIAL_GALLERY_PROJECTS
            };

            const blob = new Blob([JSON.stringify(exportData, null, 2)], {
                type: "application/json;charset=utf-8"
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `icon-maker-backup-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            showToast("Backup file downloaded", "success");
        } catch (e) {
            console.error("Export backup failed:", e);
            showToast("Could not export backup", "error");
        }
    }

    function sanitizeProjectShapeForUse(data) {
        if (!data || typeof data !== "object" || Array.isArray(data)) return null;

        const supportedTypes = new Set([
            "line", "curve", "ellipse-arc", "circle", "ellipse", "rectangle", "path"
        ]);
        if (!supportedTypes.has(data.type)) return null;

        const safeShape = structuredClone(data);
        // Serialized project data must never replace live SVG/DOM references.
        shapeDOMKeys.forEach(key => delete safeShape[key]);

        // Paint values are inserted into SVG attributes and exported markup.
        safeShape.color = safeImportedSVGPaint(safeShape.color, "#FFFFFF");
        safeShape.fill = safeImportedSVGPaint(safeShape.fill, "none");

        if (safeShape.type === "line") {
            safeShape.cap = ["butt", "round", "square"].includes(safeShape.cap)
                ? safeShape.cap
                : "round";
        }

        if (safeShape.type === "curve" || safeShape.type === "ellipse-arc") {
            safeShape.sweepFlag = Number(safeShape.sweepFlag) === 0 ? 0 : 1;
        }

        if (safeShape.type === "path") {
            if (typeof safeShape.svgPathData === "string") {
                if (safeShape.svgPathData.length > 200000) return null;
                try {
                    // The parser accepts only SVG path commands and finite numbers.
                    // Rebuild editable handles from parsed data instead of trusting
                    // imported segment/anchor objects.
                    const segments = parseSVGPathSegments(safeShape.svgPathData);
                    if (!segments.length) return null;
                    safeShape.svgEditableSegments = segments;
                    safeShape.svgAnchors = buildSVGAnchorMap(segments);
                } catch (_) {
                    return null;
                }
            } else {
                delete safeShape.svgEditableSegments;
                delete safeShape.svgAnchors;
            }
        }

        return safeShape;
    }

    function sanitizeProjectShapesForUse(sourceShapes) {
        if (!Array.isArray(sourceShapes)) return [];
        return sourceShapes.map(sanitizeProjectShapeForUse).filter(Boolean);
    }

    function restoreProjectFromBrowser() {
        const activeProject = projectManager.projects.find(p => p.id === projectManager.activeProjectId);
        if (!activeProject || !activeProject.data) return false;

        try {
            const projectData = activeProject.data;

            // Restore editor settings
            if (projectData.settings) {
                if (showCoordinatesCheckbox) {
                    showCoordinatesCheckbox.checked = projectData.settings.showCoordinates ?? false;
                    coordinateLabels.style.display = showCoordinatesCheckbox.checked ? "inline" : "none";
                }
                if (gridHighlightToggle) {
                    gridHighlightToggle.checked = projectData.settings.showGridHighlight ?? false;
                }
                if (pathStyleToggle) {
                    pathStyleToggle.checked = (projectData.settings.pathStyle ?? "straight") === "curve";
                }
                if (gridHoverMarker) gridHoverMarker.style.display = "none";
            }

            if (projectData.version !== PROJECT_FORMAT_VERSION || !Array.isArray(projectData.shapes)) {
                throw new Error("Invalid project data schema.");
            }

            const safeProjectShapes = sanitizeProjectShapesForUse(projectData.shapes);
            if (safeProjectShapes.length !== projectData.shapes.length) {
                throw new Error("Project contains unsupported or unsafe drawing data.");
            }

            isRestoringProject = true;

            // Clean up existing workspace
            shapes.forEach(shape => {
                getShapeElements(shape).forEach(el => el.remove());
                shape.handles?.forEach(h => h.remove());
            });

            shapes = [];
            connections = Array.isArray(projectData.connections)
                ? structuredClone(projectData.connections)
                : [];
            customMirrorAxes = Array.isArray(projectData.customMirrorAxes)
                ? structuredClone(projectData.customMirrorAxes)
                : [];
            selectedCustomAxisGroupId = null;
            selectedShape = null;
            selectedShapes = [];

            // Reconstruct shape objects and SVG elements
            safeProjectShapes.forEach(data => {
                const shape = createShapeFromCopy(data, true);
                if (shape) {
                    getShapeElements(shape).forEach(el => {
                        el.style.visibility = shape.hidden ? "hidden" : "visible";
                    });
                }
            });

            renderCustomMirrorAxes();

            // Restore selection
            const savedIndex = projectData.selectedShapeIndex;
            if (Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < shapes.length && !shapes[savedIndex].hidden) {
                selectShape(shapes[savedIndex]);
            } else {
                selectShape(null);
            }

            updateMeasurementPanel();
            updatePropertiesPanel();
            renderLayers();
            updateSVGSource();
            updateActiveProjectNameDisplay();

            isRestoringProject = false;
            return true;
        } catch (error) {
            isRestoringProject = false;
            console.error("Could not restore project:", error);
            return false;
        }
    }

    // ========================================================================
    // 7. UNDO / REDO HISTORY SYSTEM
    // ========================================================================
    function cloneHistoryValue(value) {
        return structuredClone(value);
    }

    function getHistorySnapshot() {
        return {
            shapes: shapes.map(shape => {
                const data = {};
                Object.keys(shape).forEach(key => {
                    if (shapeDOMKeys.has(key)) return;
                    data[key] = cloneHistoryValue(shape[key]);
                });
                return { shape, data };
            }),
            connections: structuredClone(connections),
            customMirrorAxes: structuredClone(customMirrorAxes),
            selectedCustomAxisGroupId,
            selectedShape,
            selectedShapes: [...selectedShapes]
        };
    }

    function getHistoryKey(snapshot) {
        return JSON.stringify({
            connections: snapshot.connections,
            customMirrorAxes: snapshot.customMirrorAxes || [],
            shapes: snapshot.shapes.map(item => item.data),
            selectedShape: snapshot.shapes.findIndex(item => item.shape === snapshot.selectedShape),
            selectedShapes: snapshot.selectedShapes.map(shape => snapshot.shapes.findIndex(item => item.shape === shape))
        });
    }

    function updateHistoryButtons() {
        if (undoButton) undoButton.disabled = historyIndex <= 0;
        if (redoButton) redoButton.disabled = historyIndex >= history.length - 1;
    }

    function resetProjectHistory() {
        history = [getHistorySnapshot()];
        historyIndex = 0;
        updateHistoryButtons();
    }

    function beginHistoryAction() {
        if (historyBeforeAction) return;
        historyBeforeAction = getHistorySnapshot();
    }

    function commitHistoryAction() {
        if (!historyBeforeAction) return;

        const before = historyBeforeAction;
        const after = getHistorySnapshot();
        historyBeforeAction = null;

        if (getHistoryKey(before) === getHistoryKey(after)) {
            saveProjectToBrowser();
            updateHistoryButtons();
            return;
        }

        history = history.slice(0, historyIndex + 1);
        history.push(after);

        if (history.length > HISTORY_LIMIT) {
            history.shift();
        }

        historyIndex = history.length - 1;

        saveProjectToBrowser();
        updateHistoryButtons();
        setSaveStatus(false);
    }

    function restoreHistorySnapshot(snapshot) {
        // 1. Remove current SVG elements & handles
        shapes.forEach(shape => {
            getShapeElements(shape).forEach(el => el.remove());
            shape.handles?.forEach(h => h.remove());
        });

        // 2. Restore saved shape data
        snapshot.shapes.forEach(item => {
            Object.keys(item.shape).forEach(key => {
                if (!shapeDOMKeys.has(key)) delete item.shape[key];
            });
            Object.assign(item.shape, cloneHistoryValue(item.data));
        });

        // 3. Restore order
        shapes.length = 0;
        snapshot.shapes.forEach(item => shapes.push(item.shape));

        // 4. Re-append SVG elements
        shapes.forEach(shape => {
            getShapeElements(shape).forEach(el => {
                workspace.appendChild(el);
                el.style.visibility = shape.hidden ? "hidden" : "visible";
            });

            if (shape.element && shape.color) {
                shape.element.setAttribute("stroke", shape.color);
            }
        });

        // 5. Restore selection
        selectedShape = snapshot.selectedShape;
        selectedShapes.length = 0;
        selectedShapes.push(...snapshot.selectedShapes);

        shapes.forEach(shape => {
            if (shape.element) {
                shape.element.classList.toggle("is-selected", shape === selectedShape || selectedShapes.includes(shape));
            }
        });

        // Restore custom mirror axes and persistent handle connections.
        customMirrorAxes = structuredClone(snapshot.customMirrorAxes || []);
        selectedCustomAxisGroupId = snapshot.selectedCustomAxisGroupId || null;
        renderCustomMirrorAxes();
        connections = structuredClone(snapshot.connections || []);
        // 6. Restore geometry updates
        shapes.forEach(shape => {
            if (shape.type === "line") updateLine(shape);
            else if (shape.type === "curve") updateCurve(shape);
            else if (shape.type === "path") updatePathShape(shape);
            else updateBasicShape(shape);
        });

        // 7. Restore handles for selected shapes
        if (selectedShape && !selectedShape.hidden && !selectedShape.locked) {
            createHandlesForShape(selectedShape);
        }

        hideAlignmentGuides();
        updateMeasurementPanel();
        updatePropertiesPanel();
        renderLayers();
        updateSVGSource();
        bringHandlesToFront();
        refreshConnectionHandles();
    }

    function undoAction() {
        if (historyIndex <= 0) return;
        historyIndex--;
        restoreHistorySnapshot(history[historyIndex]);
        updateHistoryButtons();
        showToast("Undo", "info");
    }

    function redoAction() {
        if (historyIndex >= history.length - 1) return;
        historyIndex++;
        restoreHistorySnapshot(history[historyIndex]);
        updateHistoryButtons();
        showToast("Redo", "info");
    }

    undoButton?.addEventListener("click", undoAction);
    redoButton?.addEventListener("click", redoAction);


    // ========================================================================
    // W3C SVG 1.1 APPENDIX F.6 EXACT ARC CONVERSION & REFLECTION MATHEMATICS
    // ========================================================================
    function arcEndpointToCenter(x1, y1, rx, ry, phiDeg, largeArc, sweep, x2, y2) {
        const phi = (phiDeg || 0) * Math.PI / 180;
        const cosPhi = Math.cos(phi);
        const sinPhi = Math.sin(phi);

        const dx2 = (x1 - x2) / 2;
        const dy2 = (y1 - y2) / 2;

        const x1p = cosPhi * dx2 + sinPhi * dy2;
        const y1p = -sinPhi * dx2 + cosPhi * dy2;

        let rxSq = rx * rx;
        let rySq = ry * ry;
        const x1pSq = x1p * x1p;
        const y1pSq = y1p * y1p;

        const radiiCheck = x1pSq / rxSq + y1pSq / rySq;
        if (radiiCheck > 1) {
            const scale = Math.sqrt(radiiCheck);
            rx *= scale;
            ry *= scale;
            rxSq = rx * rx;
            rySq = ry * ry;
        }

        const sign = (largeArc === sweep) ? -1 : 1;
        const numerator = rxSq * rySq - rxSq * y1pSq - rySq * x1pSq;
        const denominator = rxSq * y1pSq + rySq * x1pSq;
        const sq = Math.max(0, numerator / (denominator || 1));
        const coef = sign * Math.sqrt(sq);

        const cxp = coef * (rx * y1p / ry);
        const cyp = coef * -(ry * x1p / rx);

        const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
        const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

        function vectorAngle(ux, uy, vx, vy) {
            const dot = ux * vx + uy * vy;
            const len = Math.sqrt(ux * ux + uy * uy) * Math.sqrt(vx * vx + vy * vy);
            let ang = Math.acos(Math.max(-1, Math.min(1, dot / (len || 1))));
            if (ux * vy - uy * vx < 0) ang = -ang;
            return ang;
        }

        const vx1 = (x1p - cxp) / rx;
        const vy1 = (y1p - cyp) / ry;
        const vx2 = (-x1p - cxp) / rx;
        const vy2 = (-y1p - cyp) / ry;

        let startAngle = vectorAngle(1, 0, vx1, vy1);
        let deltaAngle = vectorAngle(vx1, vy1, vx2, vy2);

        if (!sweep && deltaAngle > 0) {
            deltaAngle -= 2 * Math.PI;
        } else if (sweep && deltaAngle < 0) {
            deltaAngle += 2 * Math.PI;
        }

        let endAngle = startAngle + deltaAngle;

        return { cx, cy, rx, ry, startAngle, endAngle, sweep, largeArc };
    }

    function arcCenterToEndpoints(cx, cy, r, startAngle, endAngle, sweep = 1) {
        const x1 = cx + r * Math.cos(startAngle);
        const y1 = cy + r * Math.sin(startAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);

        let delta = endAngle - startAngle;
        if (sweep) {
            while (delta < 0) delta += 2 * Math.PI;
            while (delta >= 2 * Math.PI) delta -= 2 * Math.PI;
        } else {
            while (delta > 0) delta -= 2 * Math.PI;
            while (delta <= -2 * Math.PI) delta += 2 * Math.PI;
        }

        const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;
        return { x1, y1, x2, y2, largeArc, sweep };
    }

    function reflectPointAcrossLine(px, py, x1, y1, x2, y2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) return { x: px, y: py };

        const vx = px - x1;
        const vy = py - y1;
        const t = (vx * dx + vy * dy) / lenSq;
        const projX = x1 + t * dx;
        const projY = y1 + t * dy;

        return {
            x: Math.round((2 * projX - px) * 1000) / 1000,
            y: Math.round((2 * projY - py) * 1000) / 1000
        };
    }

    // ========================================================================
    // 8. COORDINATE MAPPING, ZOOM & PAN
    // ========================================================================
    function getSVGPosition(event) {
        const point = workspace.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;

        const currentSize = artboardSize || 24;
        const svgPoint = point.matrixTransform(workspace.getScreenCTM().inverse());
        return {
            x: Math.max(0, Math.min(currentSize, svgPoint.x)),
            y: Math.max(0, Math.min(currentSize, svgPoint.y))
        };
    }

    function updateWorkspaceZoom() {
        const currentSize = artboardSize || 24;
        const viewSize = currentSize / zoomLevel;
        const maxPan = currentSize - viewSize;

        panX = Math.max(0, Math.min(maxPan, panX));
        panY = Math.max(0, Math.min(maxPan, panY));

        workspace.setAttribute("viewBox", `${panX} ${panY} ${viewSize} ${viewSize}`);
        const zoomText = `${Math.round(zoomLevel * 100)}%`;
        if (zoomLevelText) zoomLevelText.textContent = zoomText;
        if (floatZoomLevel) floatZoomLevel.textContent = zoomText;

        updateGridZoomDetail();
    }

    function setArtboardSize(size, saveHistory = true) {
        if (size !== 24 && size !== 32) size = 24;
        artboardSize = size;

        // Update selector UI buttons
        artboardSizeButtons.forEach(btn => {
            btn.classList.toggle("active", Number(btn.dataset.size) === size);
        });

        // Update workspace label
        if (workspaceDimenLabel) {
            workspaceDimenLabel.textContent = `${size} × ${size} px`;
        }

        // Update guidelines dimensions & center axes
        const minorRect = document.getElementById("minor-grid-rect");
        const majorRect = document.getElementById("major-grid-rect");

        if (minorRect) {
            minorRect.setAttribute("width", size);
            minorRect.setAttribute("height", size);
        }

        if (majorRect) {
            majorRect.setAttribute("width", size);
            majorRect.setAttribute("height", size);
        }

        // Keep eight equal major-grid divisions on both artboard sizes.
        const majorSpacing = size / 8;

        const majorPattern = document.getElementById("major-grid");
        const majorPatternPath = document.getElementById("major-grid-path");

        if (majorPattern) {
            majorPattern.setAttribute("width", majorSpacing);
            majorPattern.setAttribute("height", majorSpacing);
        }

        if (majorPatternPath) {
            majorPatternPath.setAttribute(
                "d",
                `M ${majorSpacing} 0 L 0 0 0 ${majorSpacing}`
            );
        }

        const half = size / 2;
        const vLine = document.getElementById("guide-vertical-center");
        const hLine = document.getElementById("guide-horizontal-center");
        if (vLine) {
            vLine.setAttribute("x1", half); vLine.setAttribute("x2", half);
            vLine.setAttribute("y1", 0); vLine.setAttribute("y2", size);
        }
        if (hLine) {
            hLine.setAttribute("x1", 0); hLine.setAttribute("x2", size);
            hLine.setAttribute("y1", half); hLine.setAttribute("y2", half);
        }

        // Safe Area Rect: 20x20 inside 24x24 / 28x28 inside 32x32 (inset by 2 units)
        if (safeAreaRect) {
            const inset = 2;
            const safeDim = size - inset * 2;
            safeAreaRect.setAttribute("x", inset);
            safeAreaRect.setAttribute("y", inset);
            safeAreaRect.setAttribute("width", safeDim);
            safeAreaRect.setAttribute("height", safeDim);
        }

        // Update coordinate labels (0, 4, 8, 12, 16, 20, 24, 28, 32)
        if (coordinateLabels) {
            let labelsHtml = "";
            for (let i = 0; i <= size; i += 4) {
                const xPos = i === 0 ? 0.5 : (i === size ? size - 0.5 : i);
                labelsHtml += `<text x="${xPos}" y="0.65">${i}</text>`;
                if (i > 0) {
                    const yPos = i === size ? size - 0.5 : i + 0.2;
                    labelsHtml += `<text x="0.55" y="${yPos}">${i}</text>`;
                }
            }
            coordinateLabels.innerHTML = labelsHtml;
        }

        // Save artboardSize to active project
        const activeProj = getActiveProject();
        if (activeProj) {
            if (!activeProj.data) activeProj.data = {};
            if (!activeProj.data.settings) activeProj.data.settings = {};
            activeProj.data.settings.artboardSize = size;
            saveProjectToBrowser();
        }

        updateWorkspaceZoom();
        updateSVGSource();

        if (saveHistory) {
            commitHistoryAction();
            showToast(`Workspace set to ${size}×${size}px`, "info");
        }
    }

    function setGridDisplayMode(mode) {
        currentGridDisplayMode = mode;
        if (gridModeSelect) {
            gridModeSelect.value = mode;
            gridModeDropdown?.refresh();
        }

        const minorRect = document.getElementById("minor-grid-rect");
        const majorRect = document.getElementById("major-grid-rect");
        const vLine = document.getElementById("guide-vertical-center");
        const hLine = document.getElementById("guide-horizontal-center");

        if (mode === "clean") {
            if (workspaceGuidelines) workspaceGuidelines.style.display = "none";
            if (coordinateLabels) coordinateLabels.style.display = "none";
            if (safeAreaRect) safeAreaRect.style.display = "none";
            if (dotGridBg) dotGridBg.style.display = "none";
        } else if (mode === "keyframe") {
            if (workspaceGuidelines) workspaceGuidelines.style.display = "block";
            if (minorRect) minorRect.style.display = "none";
            if (majorRect) majorRect.style.display = "none";
            if (vLine) vLine.style.display = "block";
            if (hLine) hLine.style.display = "block";
            if (safeAreaRect) safeAreaRect.style.display = showSafeAreaCheckbox?.checked ? "block" : "none";
            if (coordinateLabels) coordinateLabels.style.display = showCoordinatesCheckbox?.checked ? "block" : "none";
            if (dotGridBg) dotGridBg.style.display = "none";
        } else { // "full"
            if (workspaceGuidelines) workspaceGuidelines.style.display = "block";
            if (minorRect) minorRect.style.display = "block";
            if (majorRect) majorRect.style.display = "block";
            if (vLine) vLine.style.display = "block";
            if (hLine) hLine.style.display = "block";
            if (safeAreaRect) safeAreaRect.style.display = showSafeAreaCheckbox?.checked ? "block" : "none";
            if (coordinateLabels) coordinateLabels.style.display = showCoordinatesCheckbox?.checked ? "block" : "none";
            if (dotGridBg) dotGridBg.style.display = "none";
        }
        updateGridZoomDetail();
    }

    // Fine subdivisions are visual guides only.
    // They do not change snapping or drawing coordinates.
    function updateGridZoomDetail() {
        const showFineGrid = currentGridDisplayMode === "full";

        const halfGrid = document.getElementById("half-grid-rect");
        const quarterGrid = document.getElementById("quarter-grid-rect");

        if (halfGrid) {
            halfGrid.style.display =
                showFineGrid && zoomLevel >= 2 ? "block" : "none";
        }

        if (quarterGrid) {
            quarterGrid.style.display =
                showFineGrid && zoomLevel >= 3.25 ? "block" : "none";
        }

        if (dotGridBg) {
            dotGridBg.style.display = "none";
        }
    }
    artboardSizeButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            const size = Number(btn.dataset.size);
            if (size && size !== artboardSize) {
                setArtboardSize(size, true);
            }
        });
    });

    showSafeAreaCheckbox?.addEventListener("change", () => {
        if (safeAreaRect) {
            safeAreaRect.style.display = showSafeAreaCheckbox.checked ? "block" : "none";
        }
    });

    gridModeSelect?.addEventListener("change", () => {
        setGridDisplayMode(gridModeSelect.value);
    });

    [zoomInButton, floatZoomIn].forEach(btn => {
        btn?.addEventListener("click", () => {
            zoomLevel = Math.min(MAX_ZOOM, zoomLevel + ZOOM_STEP);
            updateWorkspaceZoom();
        });
    });

    [zoomOutButton, floatZoomOut].forEach(btn => {
        btn?.addEventListener("click", () => {
            zoomLevel = Math.max(MIN_ZOOM, zoomLevel - ZOOM_STEP);
            updateWorkspaceZoom();
        });
    });

    [zoomResetButton, floatZoomLevel, floatZoomResetButton].forEach(btn => {
        btn?.addEventListener("click", () => {
            zoomLevel = 1;
            panX = 0;
            panY = 0;
            updateWorkspaceZoom();
        });
    });

    // Panning & Wheel Zoom (Ctrl + Wheel or Alt + Wheel)
    workspaceContainer?.addEventListener("wheel", event => {
        if (event.ctrlKey || event.altKey) {
            event.preventDefault();
            const zoomFactor = Math.exp(-event.deltaY * 0.005);
            zoomLevel = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomLevel * zoomFactor));
            updateWorkspaceZoom();
            return;
        }

        if (zoomLevel <= 1 || event.deltaMode !== 0) return;
        event.preventDefault();

        const currentSize = artboardSize || 24;
        const viewSize = currentSize / zoomLevel;
        const rect = workspace.getBoundingClientRect();
        panX += event.deltaX * (viewSize / rect.width);
        panY += event.deltaY * (viewSize / rect.height);
        updateWorkspaceZoom();
    }, { passive: false });

    // ========================================================================
    // 9. TOOL DRAG & DROP AND WORKSPACE CREATION
    // ========================================================================
    tools.forEach(tool => {
        tool.addEventListener("dragstart", event => {
            draggingTool = tool.dataset.tool;
            event.dataTransfer.setData("text/plain", draggingTool);
        });

        tool.addEventListener("dragend", () => {
            draggingTool = null;
            if (dropPreview) {
                dropPreview.remove();
                dropPreview = null;
            }
        });
    });

    workspace.addEventListener("dragover", event => {
        event.preventDefault();
        if (!draggingTool) return;
        const pos = getSVGPosition(event);
        updateDropPreview(pos.x, pos.y);
    });

    workspace.addEventListener("dragleave", event => {
        if (!workspace.contains(event.relatedTarget)) {
            if (dropPreview) {
                dropPreview.remove();
                dropPreview = null;
            }
        }
    });

    function updateDropPreview(x, y) {
        if (dropPreview) {
            dropPreview.remove();
            dropPreview = null;
        }

        const previewColor = document.body.classList.contains("light-theme")
            ? "#000000"
            : "#83B5FF";

        if (draggingTool === "line") {
            dropPreview = document.createElementNS(SVG_NS, "line");
            dropPreview.setAttribute("x1", Math.max(0, x - 3));
            dropPreview.setAttribute("y1", y);
            dropPreview.setAttribute("x2", Math.min(24, x + 3));
            dropPreview.setAttribute("y2", y);
        } else if (draggingTool === "curve") {
            dropPreview = document.createElementNS(SVG_NS, "path");
            dropPreview.setAttribute("d", `M ${Math.max(0, x - 3)} ${y} A 3 3 0 0 1 ${Math.min(24, x + 3)} ${y}`);
            dropPreview.setAttribute("fill", "none");
        } else if (draggingTool === "bezier") {
            dropPreview = document.createElementNS(SVG_NS, "path");

            dropPreview.setAttribute(
                "d",
                `M ${Math.max(0, x - 3)} ${y + 1.5}
         C ${Math.max(0, x - 1.5)} ${Math.max(0, y - 2.5)}
           ${Math.min(artboardSize, x + 1.5)} ${Math.max(0, y - 2.5)}
           ${Math.min(artboardSize, x + 3)} ${y + 1.5}`
            );

            dropPreview.setAttribute("fill", "none");
        } else if (draggingTool === "circle") {
            dropPreview = document.createElementNS(SVG_NS, "circle");
            dropPreview.setAttribute("cx", x);
            dropPreview.setAttribute("cy", y);
            dropPreview.setAttribute("r", "2.5");
            dropPreview.setAttribute("fill", "none");
        } else if (draggingTool === "ellipse") {
            dropPreview = document.createElementNS(SVG_NS, "ellipse");
            dropPreview.setAttribute("cx", x);
            dropPreview.setAttribute("cy", y);
            dropPreview.setAttribute("rx", "3");
            dropPreview.setAttribute("ry", "2");
            dropPreview.setAttribute("fill", "none");
        } else if (draggingTool === "ellipse-arc") {
            dropPreview = document.createElementNS(SVG_NS, "path");

            dropPreview.setAttribute(
                "d",
                `M ${x - 3} ${y} A 3 2 0 0 1 ${x + 3} ${y}`
            );

            dropPreview.setAttribute("fill", "none");
        } else if (draggingTool === "rectangle") {
            dropPreview = document.createElementNS(SVG_NS, "rect");
            dropPreview.setAttribute("x", Math.max(0, x - 2.5));
            dropPreview.setAttribute("y", Math.max(0, y - 2));
            dropPreview.setAttribute("width", "5");
            dropPreview.setAttribute("height", "4");
            dropPreview.setAttribute("fill", "none");
        }

        if (!dropPreview) return;

        dropPreview.setAttribute("stroke", previewColor);
        dropPreview.setAttribute("stroke-width", "1.2");
        dropPreview.setAttribute("stroke-linecap", "round");
        dropPreview.setAttribute("stroke-linejoin", "round");
        dropPreview.setAttribute("stroke-dasharray", "0.65 0.35");
        dropPreview.setAttribute("opacity", "0.95");
        dropPreview.setAttribute("pointer-events", "none");
        dropPreview.classList.add("drop-preview");

        workspace.appendChild(dropPreview);
        bringHandlesToFront();
    }

    workspace.addEventListener("drop", event => {
        event.preventDefault();
        beginHistoryAction();

        const type = event.dataTransfer.getData("text/plain") || draggingTool;
        const position = getSVGPosition(event);

        if (dropPreview) {
            dropPreview.remove();
            dropPreview = null;
        }

        if (type === "cutout") {
            if (!selectedShape || selectedShape.type !== "path" || selectedShape.locked || selectedShape.hidden) {
                showToast("Select a path shape first to cut out a hole", "error");
                return;
            }

            const preview = document.createElementNS(SVG_NS, "path");
            preview.setAttribute("fill", "none");
            preview.setAttribute("stroke", "#F472B6");
            preview.setAttribute("stroke-width", "0.08");
            preview.setAttribute("stroke-dasharray", "0.4 0.2");
            preview.setAttribute("stroke-linecap", "round");
            preview.setAttribute("stroke-linejoin", "round");
            preview.style.pointerEvents = "none";
            workspace.appendChild(preview);

            pathDrawing = {
                mode: "cutout",
                shape: selectedShape,
                points: [position],
                curved: false,
                preview: preview
            };

            showToast("Click points to cut out hole. Press Enter to finish.", "info");
        } else if (type === "path") {
            const preview = document.createElementNS(SVG_NS, "path");
            preview.setAttribute("fill", "none");
            preview.setAttribute("stroke", "#A78BFA");
            preview.setAttribute("stroke-width", "0.15");
            preview.setAttribute("stroke-linecap", "round");
            preview.setAttribute("stroke-linejoin", "round");
            preview.style.pointerEvents = "none";
            workspace.appendChild(preview);

            pathDrawing = {
                mode: "path",
                points: [position],
                curved: pathStyleToggle?.checked ?? false,
                preview: preview
            };

            selectShape(null);
            showToast("Click to place vertices. Press Enter to complete.", "info");
        } else if (type === "line") {
            createLine(position.x, position.y);
        } else if (type === "curve") {
            createCurve(position.x, position.y);
        } else if (type === "bezier") {
            createBezierCurve(position.x, position.y);
        } else if (type === "ellipse-arc") {
            createEllipseArc(position.x, position.y);
        } else {
            createOtherShape(type, position.x, position.y);
        }

        draggingTool = null;

        if (!pathDrawing) {
            commitHistoryAction();
        }
    });

    // ========================================================================
    // 10. SHAPE FACTORIES (LINE, CURVE, CIRCLE, RECTANGLE, PATH)
    // ========================================================================
    let isApplyingLiveSymmetry = false;
    let isSyncingSymmetryGroup = false;

    function getShapeData(shape) {
        const data = {};

        Object.keys(shape).forEach(key => {
            if (!shapeDOMKeys.has(key)) {
                data[key] = structuredClone(shape[key]);
            }
        });

        return data;
    }

    function reflectSymmetryPoint(x, y, axis) {
        const dx = axis.x2 - axis.x1;
        const dy = axis.y2 - axis.y1;
        const lengthSquared = dx * dx + dy * dy;

        if (lengthSquared < 0.000001) {
            return { x, y };
        }

        const t = (
            (x - axis.x1) * dx +
            (y - axis.y1) * dy
        ) / lengthSquared;

        const projectedX = axis.x1 + t * dx;
        const projectedY = axis.y1 + t * dy;

        return {
            x: 2 * projectedX - x,
            y: 2 * projectedY - y
        };
    }

    function getActiveSymmetryAxes() {
        const axes = [];

        if (liveSymmetryV) {
            axes.push({
                type: "vertical",
                x1: artboardSize / 2,
                y1: 0,
                x2: artboardSize / 2,
                y2: artboardSize
            });
        }

        if (liveSymmetryH) {
            axes.push({
                type: "horizontal",
                x1: 0,
                y1: artboardSize / 2,
                x2: artboardSize,
                y2: artboardSize / 2
            });
        }

        customMirrorAxes.forEach(axis => {
            if (axis.active !== false) {
                axes.push({
                    type: "custom",
                    x1: axis.x1,
                    y1: axis.y1,
                    x2: axis.x2,
                    y2: axis.y2
                });
            }
        });

        return axes;
    }




    function reflectShapeData(data, axis) {
        const reflect = (x, y) =>
            reflectSymmetryPoint(x, y, axis);

        const axisAngle = Math.atan2(
            axis.y2 - axis.y1,
            axis.x2 - axis.x1
        );

        if (data.type === "line") {
            const p1 = reflect(data.x1, data.y1);
            const p2 = reflect(data.x2, data.y2);

            data.x1 = p1.x;
            data.y1 = p1.y;
            data.x2 = p2.x;
            data.y2 = p2.y;
        }

        else if (data.type === "curve") {
            const start = reflect(
                data.cx + data.radius * Math.cos(data.startAngle),
                data.cy + data.radius * Math.sin(data.startAngle)
            );

            const end = reflect(
                data.cx + data.radius * Math.cos(data.endAngle),
                data.cy + data.radius * Math.sin(data.endAngle)
            );

            const center = reflect(data.cx, data.cy);

            data.cx = center.x;
            data.cy = center.y;

            data.startAngle = Math.atan2(
                start.y - center.y,
                start.x - center.x
            );

            data.endAngle = Math.atan2(
                end.y - center.y,
                end.x - center.x
            );
            data.sweepFlag = data.sweepFlag === 0 ? 1 : 0;
        }

        else if (data.type === "ellipse-arc") {
            const center = reflect(data.cx, data.cy);

            data.cx = center.x;
            data.cy = center.y;

            data.rotation =
                2 * axisAngle - (data.rotation || 0);

            data.startAngle = -data.startAngle;
            data.endAngle = -data.endAngle;

            data.sweepFlag = data.sweepFlag === 0 ? 1 : 0;
        }

        else if (
            data.type === "circle" ||
            data.type === "ellipse"
        ) {
            const center = reflect(data.cx, data.cy);

            data.cx = center.x;
            data.cy = center.y;
        }

        else if (data.type === "rectangle") {
            const center = reflect(
                data.x + data.width / 2,
                data.y + data.height / 2
            );

            data.x = center.x - data.width / 2;
            data.y = center.y - data.height / 2;
        }

        else if (data.type === "path") {
            // Reflect the Bézier path's movement offset.
            const offsetOrigin = reflect(0, 0);
            const offsetPoint = reflect(
                data.offsetX || 0,
                data.offsetY || 0
            );

            data.offsetX = offsetPoint.x - offsetOrigin.x;
            data.offsetY = offsetPoint.y - offsetOrigin.y;

            // Normal editable paths
            data.points = (data.points || []).map(point =>
                reflect(point.x, point.y)
            );

            data.holes = (data.holes || []).map(hole => {
                const points = Array.isArray(hole)
                    ? hole
                    : hole.points;

                const reflected = (points || []).map(point =>
                    reflect(point.x, point.y)
                );

                return Array.isArray(hole)
                    ? reflected
                    : { ...hole, points: reflected };
            });

            // SVG paths, including Bézier curves
            if (Array.isArray(data.svgEditableSegments)) {

                data.svgEditableSegments.forEach(segment => {

                    const coordinatePairs = [
                        ["x", "y"],
                        ["x1", "y1"],
                        ["cx", "cy"],
                        ["cx1", "cy1"],
                        ["cx2", "cy2"]
                    ];

                    coordinatePairs.forEach(([xKey, yKey]) => {
                        if (
                            typeof segment[xKey] === "number" &&
                            typeof segment[yKey] === "number"
                        ) {
                            const point = reflect(
                                segment[xKey],
                                segment[yKey]
                            );

                            segment[xKey] = point.x;
                            segment[yKey] = point.y;
                        }
                    });

                    // SVG elliptical arc segments
                    if (segment.type === "arc") {
                        segment.rotation =
                            2 * axisAngle - (segment.rotation || 0);

                        segment.sweep = segment.sweep === 0 ? 1 : 0;
                    }
                });

                // Rebuild the SVG path from its reflected segments
                data.svgPathData = serializeSVGSegments(
                    data.svgEditableSegments
                );

                data.svgAnchors = buildSVGAnchorMap(
                    data.svgEditableSegments
                );
            }
        }

        return data;
    }





    function getSymmetryShapeCenter(data) {
        if (data.type === "line") {
            return { x: (data.x1 + data.x2) / 2, y: (data.y1 + data.y2) / 2 };
        }

        if (
            data.type === "curve" ||
            data.type === "ellipse-arc" ||
            data.type === "circle" ||
            data.type === "ellipse"
        ) {
            return { x: data.cx, y: data.cy };
        }

        if (data.type === "rectangle") {
            return {
                x: data.x + data.width / 2,
                y: data.y + data.height / 2
            };
        }

        const points = [];
        const addPoints = list => {
            (list || []).forEach(point => {
                if (Number.isFinite(point.x) && Number.isFinite(point.y)) {
                    points.push(point);
                }
            });
        };

        addPoints(data.points);
        (data.holes || []).forEach(hole =>
            addPoints(Array.isArray(hole) ? hole : hole.points)
        );

        if (Array.isArray(data.svgEditableSegments)) {
            data.svgEditableSegments.forEach(segment => {
                [["x", "y"], ["x1", "y1"], ["cx", "cy"],
                    ["cx1", "cy1"], ["cx2", "cy2"]].forEach(([xKey, yKey]) => {
                    if (
                        Number.isFinite(segment[xKey]) &&
                        Number.isFinite(segment[yKey])
                    ) {
                        points.push({ x: segment[xKey], y: segment[yKey] });
                    }
                });
            });
        }

        if (points.length) {
            return {
                x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
                y: points.reduce((sum, point) => sum + point.y, 0) / points.length
            };
        }

        return { x: artboardSize / 2, y: artboardSize / 2 };
    }

    function getSymmetryGeometryKey(data) {
        const ignored = new Set([
            "id", "name", "color", "fill", "hidden", "locked",
            "strokeWidth", "cap", "opacity",
            "symmetryGroupId", "symmetryMember", "symmetryTransforms",
            "element", "handles"
        ]);

        const clean = value => {
            if (typeof value === "number") {
                return Number.isFinite(value)
                    ? Math.round(value * 10000) / 10000
                    : null;
            }

            if (Array.isArray(value)) return value.map(clean);

            if (value && typeof value === "object") {
                const result = {};
                Object.keys(value).sort().forEach(key => {
                    if (!ignored.has(key)) result[key] = clean(value[key]);
                });
                return result;
            }

            return value;
        };

        return JSON.stringify(clean(data));
    }

    function getConcurrentSymmetrySectors(axes) {
        if (axes.length < 2) return null;

        const first = axes[0];
        const second = axes.find(axis =>
            Math.abs(
                (first.x2 - first.x1) * (axis.y2 - axis.y1) -
                (first.y2 - first.y1) * (axis.x2 - axis.x1)
            ) > 0.000001
        );

        if (!second) return null;

        const x1 = first.x1;
        const y1 = first.y1;
        const dx1 = first.x2 - first.x1;
        const dy1 = first.y2 - first.y1;
        const x2 = second.x1;
        const y2 = second.y1;
        const dx2 = second.x2 - second.x1;
        const dy2 = second.y2 - second.y1;
        const denominator = dx1 * dy2 - dy1 * dx2;

        const t = ((x2 - x1) * dy2 - (y2 - y1) * dx2) / denominator;
        const center = { x: x1 + t * dx1, y: y1 + t * dy1 };

        const tolerance = Math.max(0.05, artboardSize * 0.0005);
        const allMeet = axes.every(axis => {
            const dx = axis.x2 - axis.x1;
            const dy = axis.y2 - axis.y1;
            const length = Math.hypot(dx, dy);
            if (length < 0.000001) return false;

            const distance = Math.abs(
                dx * (center.y - axis.y1) -
                dy * (center.x - axis.x1)
            ) / length;

            return distance <= tolerance;
        });

        if (!allMeet) return null;

        const rays = [];
        axes.forEach((axis, axisIndex) => {
            const angle = Math.atan2(
                axis.y2 - axis.y1,
                axis.x2 - axis.x1
            );
            const normalize = value => {
                value %= Math.PI * 2;
                return value < 0 ? value + Math.PI * 2 : value;
            };

            rays.push({ angle: normalize(angle), axisIndex });
            rays.push({ angle: normalize(angle + Math.PI), axisIndex });
        });

        rays.sort((a, b) => a.angle - b.angle);

        // Coincident axes are one mirror boundary, not multiple boundaries.
        const uniqueRays = [];
        rays.forEach(ray => {
            const previous = uniqueRays[uniqueRays.length - 1];
            if (
                previous &&
                Math.abs(previous.angle - ray.angle) < 0.00001
            ) {
                return;
            }
            uniqueRays.push(ray);
        });

        if (uniqueRays.length < 2) return null;

        return { center, rays: uniqueRays };
    }

    function getSymmetrySectorIndex(data, sectorMap) {
        const center = getSymmetryShapeCenter(data);
        const angle = Math.atan2(
            center.y - sectorMap.center.y,
            center.x - sectorMap.center.x
        );
        const normalized = angle < 0 ? angle + Math.PI * 2 : angle;
        const rays = sectorMap.rays;

        for (let i = 0; i < rays.length; i++) {
            const next = (i + 1) % rays.length;
            const start = rays[i].angle;
            const end = next === 0
                ? rays[next].angle + Math.PI * 2
                : rays[next].angle;
            const adjusted = normalized < start
                ? normalized + Math.PI * 2
                : normalized;

            if (adjusted >= start - 0.000001 && adjusted < end - 0.000001) {
                return i;
            }
        }

        return 0;
    }

    function applyLiveSymmetry(sourceShape) {
        if (
            isApplyingLiveSymmetry ||
            isCreatingShapeCopy ||
            isRestoringProject ||
            !sourceShape ||
            sourceShape.symmetryGroupId
        ) {
            return;
        }

        const axes = getActiveSymmetryAxes();
        if (!axes.length) return;

        const groupId = crypto.randomUUID();
        const savedAxes = structuredClone(axes);

        sourceShape.symmetryGroupId = groupId;
        sourceShape.symmetryMember = "original";
        sourceShape.symmetryTransforms = [];

        isApplyingLiveSymmetry = true;

        try {
            const originalData = getShapeData(sourceShape);
            const sectorMap = getConcurrentSymmetrySectors(savedAxes);
            const queue = [{
                data: structuredClone(originalData),
                transforms: [],
                sector: sectorMap
                    ? getSymmetrySectorIndex(originalData, sectorMap)
                    : null
            }];

            const createdKeys = new Set([
                getSymmetryGeometryKey(originalData)
            ]);
            const occupiedSectors = new Set(
                sectorMap ? [queue[0].sector] : []
            );
            const generated = [];

            // With concurrent axes, each sector has exactly two neighboring
            // boundaries. A newly created copy is queued and checks its own
            // two boundaries, so propagation naturally fills the whole fan.
            // For non-concurrent axes, use geometric de-duplication and keep
            // reflected copies inside the artboard to prevent endless growth.
            while (queue.length) {
                const current = queue.shift();
                let adjacentAxes;

                if (sectorMap) {
                    const rays = sectorMap.rays;
                    const sectorIndex = current.sector;
                    const previousRay = rays[sectorIndex];
                    const nextRay = rays[(sectorIndex + 1) % rays.length];

                    adjacentAxes = [
                        savedAxes[previousRay.axisIndex],
                        savedAxes[nextRay.axisIndex]
                    ].filter((axis, index, list) =>
                        axis && list.indexOf(axis) === index
                    );
                } else {
                    adjacentAxes = savedAxes;
                }

                adjacentAxes.forEach(axis => {
                    const reflected = structuredClone(current.data);
                    reflectShapeData(reflected, axis);

                    const center = getSymmetryShapeCenter(reflected);

                    if (
                        !sectorMap &&
                        (
                            center.x < -0.001 ||
                            center.y < -0.001 ||
                            center.x > artboardSize + 0.001 ||
                            center.y > artboardSize + 0.001
                        )
                    ) {
                        return;
                    }

                    const geometryKey = getSymmetryGeometryKey(reflected);
                    if (createdKeys.has(geometryKey)) return;

                    let nextSector = null;
                    if (sectorMap) {
                        nextSector = getSymmetrySectorIndex(reflected, sectorMap);
                        if (occupiedSectors.has(nextSector)) return;
                        occupiedSectors.add(nextSector);
                    }

                    createdKeys.add(geometryKey);

                    const transforms = [
                        ...current.transforms,
                        structuredClone(axis)
                    ];

                    generated.push({
                        data: reflected,
                        transforms
                    });

                    queue.push({
                        data: reflected,
                        transforms,
                        sector: nextSector
                    });
                });
            }

            generated.forEach((item, index) => {
                const data = item.data;

                data.name =
                    sourceShape.name || sourceShape.type;
                data.symmetryGroupId = groupId;
                data.symmetryMember = `member-${index + 1}`;
                data.symmetryTransforms = item.transforms;

                createShapeFromCopy(data);
            });
        } finally {
            isApplyingLiveSymmetry = false;
        }
    }

    function updateSymmetryMember(member) {
        if (member.type === "line") {
            updateLine(member);
        } else if (member.type === "curve") {
            updateCurve(member);
        } else if (member.type === "ellipse-arc") {
            updateEllipseArc(member);
        } else if (
            member.type === "circle" ||
            member.type === "ellipse" ||
            member.type === "rectangle"
        ) {
            updateBasicShape(member);
        } else if (member.type === "path") {
            updatePathShape(member);
        }
    }


    function syncSymmetryGroup(editedShape) {
        if (
            isSyncingSymmetryGroup ||
            !editedShape ||
            !editedShape.symmetryGroupId
        ) {
            return;
        }

        const members = getSymmetryGroupMembers(editedShape);

        if (members.length <= 1) return;

        const sourceData = getShapeData(editedShape);

        isSyncingSymmetryGroup = true;

        try {
            // First convert the edited member back into
            // the original member's coordinate system.
            const originalData = structuredClone(sourceData);

            const sourceTransforms =
                editedShape.symmetryTransforms || [];

            // Reverse the transforms in reverse order.
            [...sourceTransforms].reverse().forEach(axis => {
                reflectShapeData(originalData, axis);
            });

            // Now generate every other member from the original.
            members.forEach(member => {
                if (member === editedShape) return;

                const data = structuredClone(originalData);

                const targetTransforms =
                    member.symmetryTransforms || [];

                targetTransforms.forEach(axis => {
                    reflectShapeData(data, axis);
                });

                delete data.id;
                delete data.symmetryGroupId;
                delete data.symmetryMember;
                delete data.symmetryTransforms;

                Object.assign(member, data);

                updateSymmetryMember(member);
            });
        } finally {
            isSyncingSymmetryGroup = false;
        }
    }




    function getShapeElements(shape) {
        // Mark only actual artwork elements for theme-aware preview styling
        if (shape.element) {
            shape.element.classList.add("svg-artwork");
        }

        if (shape.strokeElement) {
            shape.strokeElement.classList.add("svg-artwork");
        }
        if (shape.type === "line") {
            return [shape.hoverBg, shape.element, shape.guideBg, shape.guide, shape.hitLine].filter(Boolean);
        }
        if (shape.type === "curve") {
            return [shape.element, shape.guideBg, shape.guide, shape.hitPath, shape.horizontalGuide, shape.angleGuide].filter(Boolean);
        }
        if (shape.type === "ellipse-arc") {
            return [
                shape.element,
                shape.hitPath,
                ...(shape.helperGuides || [])
            ].filter(Boolean);
        }
        if (shape.type === "path") {
            return [shape.element, shape.strokeElement].filter(Boolean);
        }
        return [shape.element].filter(Boolean);
    }

    function createLine(x, y) {
        const color = getNextColor("line");

        const hoverBg = document.createElementNS(SVG_NS, "line");
        const line = document.createElementNS(SVG_NS, "line");
        line.classList.add("svg-artwork");
        const hitLine = document.createElementNS(SVG_NS, "line");
        const guideBg = document.createElementNS(SVG_NS, "line");
        const guide = document.createElementNS(SVG_NS, "line");
        const horizontalGuide = document.createElementNS(SVG_NS, "line");
        const verticalGuide = document.createElementNS(SVG_NS, "line");
        const alignedGuide = document.createElementNS(SVG_NS, "line");
        const perpendicularGuide = document.createElementNS(SVG_NS, "line");

        const shape = {
            type: "line",
            name: "Line",
            x1: Math.max(0, x - 3),
            y1: y,
            x2: Math.min(artboardSize, x + 3),
            y2: y,
            width: 2,
            cap: "round",
            color: color,
            hidden: false,
            locked: false,
            element: line,
            hoverBg: hoverBg,
            guideBg: guideBg,
            guide: guide,
            hitLine: hitLine,
            handles: [],
            horizontalGuide: horizontalGuide,
            alignedGuide: alignedGuide,
            perpendicularGuide: perpendicularGuide,
            verticalGuide: verticalGuide
        };
        [
            horizontalGuide,
            verticalGuide,
            alignedGuide,
            perpendicularGuide
        ].forEach(el => {
            el.setAttribute("stroke", "#FBBF24");
            el.setAttribute("stroke-width", "0.12");
            el.setAttribute("stroke-dasharray", "0.4 0.3");
            el.setAttribute("fill", "none");
            el.setAttribute("pointer-events", "none");
            el.style.display = "none";
        });

        hoverBg.setAttribute("stroke", "#60A5FA");
        hoverBg.setAttribute("stroke-width", "1.5");
        hoverBg.setAttribute("stroke-linecap", "round");
        hoverBg.setAttribute("opacity", "0.7");
        hoverBg.setAttribute("pointer-events", "none");
        hoverBg.style.display = "none";

        line.setAttribute("stroke", color);
        line.setAttribute("stroke-width", shape.width);
        line.setAttribute("stroke-linecap", shape.cap);
        line.setAttribute("pointer-events", "none");

        hitLine.classList.add("line-hit-area");
        hitLine.setAttribute("stroke", "transparent");
        hitLine.setAttribute("stroke-width", "1.2");
        hitLine.setAttribute("stroke-linecap", "round");
        hitLine.setAttribute("pointer-events", "stroke");
        hitLine.style.cursor = "move";

        guideBg.setAttribute("stroke", "#475569");
        guideBg.setAttribute("stroke-width", "0.8");
        guideBg.setAttribute("stroke-linecap", "round");
        guideBg.setAttribute("pointer-events", "none");
        guideBg.style.display = "none";

        guide.setAttribute("stroke", "#FFFFFF");
        guide.setAttribute("stroke-width", "0.12");
        guide.setAttribute("stroke-dasharray", "0.35 0.25");
        guide.setAttribute("pointer-events", "none");

        hitLine.addEventListener("pointerenter", () => {
            hoverBg.style.display = "block";
            guideBg.style.display = "block";

            // Fixed guides
            horizontalGuide.style.display = "block";
            verticalGuide.style.display = "block";

            // Rotating guides
            alignedGuide.style.display = "block";
            perpendicularGuide.style.display = "block";
        });

        hitLine.addEventListener("pointerleave", () => {
            hoverBg.style.display = "none";
            guideBg.style.display = "none";

            // Fixed guides
            horizontalGuide.style.display = "none";
            verticalGuide.style.display = "none";

            // Rotating guides
            alignedGuide.style.display = "none";
            perpendicularGuide.style.display = "none";
        });
        workspace.appendChild(horizontalGuide);
        workspace.appendChild(verticalGuide);
        workspace.appendChild(hoverBg);
        workspace.appendChild(line);
        workspace.appendChild(guideBg);
        workspace.appendChild(guide);
        workspace.appendChild(hitLine);
        workspace.appendChild(alignedGuide);
        workspace.appendChild(perpendicularGuide);

        shapes.push(shape);
        updateLine(shape);
        selectShape(shape);
        applyLiveSymmetry(shape);
        return shape;
    }

    function createCurve(x, y) {
        const color = getNextColor("curve");

        // Existing elements
        const horizontalGuide = document.createElementNS(SVG_NS, "line");
        const angleGuide = document.createElementNS(SVG_NS, "line");
        const path = document.createElementNS(SVG_NS, "path");
        const hitPath = document.createElementNS(SVG_NS, "path");
        const guideBg = document.createElementNS(SVG_NS, "path");
        const guide = document.createElementNS(SVG_NS, "path");

        // NEW: Curve guides
        const circumferenceGuide = document.createElementNS(SVG_NS, "circle");
        const verticalGuide = document.createElementNS(SVG_NS, "line");
        const startRadialGuide = document.createElementNS(SVG_NS, "line");
        const endRadialGuide = document.createElementNS(SVG_NS, "line");

        const shape = {
            type: "curve",
            name: "Curve",
            cx: x,
            cy: y,
            radius: 3,
            startAngle: Math.PI,
            endAngle: 0,
            color: color,
            strokeWidth: 2,
            hidden: false,
            sweepFlag: 1,
            locked: false,

            element: path,
            hitPath: hitPath,
            guideBg: guideBg,
            guide: guide,
            handles: [],

            horizontalGuide: horizontalGuide,
            angleGuide: angleGuide,

            // NEW guide elements
            circumferenceGuide: circumferenceGuide,
            verticalGuide: verticalGuide,
            startRadialGuide: startRadialGuide,
            endRadialGuide: endRadialGuide,
        };

        // Hit area
        hitPath.setAttribute("fill", "none");
        hitPath.setAttribute("stroke", "transparent");
        hitPath.setAttribute("stroke-width", "3");
        hitPath.setAttribute("stroke-linecap", "round");
        hitPath.setAttribute("pointer-events", "stroke");
        hitPath.style.cursor = "move";

        // Main curve
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", color);
        path.setAttribute("stroke-width", "2");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("pointer-events", "none");

        // Existing background guide
        guideBg.setAttribute("fill", "none");
        guideBg.setAttribute("stroke", "#334155");
        guideBg.setAttribute("stroke-width", "1.7");
        guideBg.setAttribute("stroke-linecap", "round");
        guideBg.setAttribute("pointer-events", "none");
        guideBg.style.display = "none";

        // Existing curve guide
        guide.setAttribute("fill", "none");
        guide.setAttribute("stroke", "#FFFFFF");
        guide.setAttribute("stroke-width", "0.12");
        guide.setAttribute("stroke-dasharray", "0.35 0.25");
        guide.setAttribute("pointer-events", "none");

        // Shared guide styling
        const styleGuide = (element, color = "#FBBF24", width = "0.12") => {
            element.setAttribute("stroke", color);
            element.setAttribute("stroke-width", width);
            element.setAttribute("stroke-dasharray", "0.4 0.3");
            element.setAttribute("fill", "none");
            element.setAttribute("pointer-events", "none");
            element.style.display = "none";
        };

        styleGuide(horizontalGuide);
        styleGuide(angleGuide);
        styleGuide(verticalGuide);
        styleGuide(startRadialGuide);
        styleGuide(endRadialGuide);

        // Full circumference
        circumferenceGuide.setAttribute("fill", "none");
        circumferenceGuide.setAttribute("stroke", "#94A3B8");
        circumferenceGuide.setAttribute("stroke-width", "0.12");
        circumferenceGuide.setAttribute("stroke-dasharray", "0.3 0.25");
        circumferenceGuide.setAttribute("pointer-events", "none");
        circumferenceGuide.style.display = "none";

        // Show guides when hovering over the curve
        function showCurveGuides() {
            [
                circumferenceGuide,
                horizontalGuide,
                verticalGuide,
                angleGuide,
                startRadialGuide,
                endRadialGuide
            ].forEach(el => el.style.display = "block");

            guideBg.style.display = "block";
        }

        function hideCurveGuides() {
            [
                circumferenceGuide,
                horizontalGuide,
                verticalGuide,
                angleGuide,
                startRadialGuide,
                endRadialGuide
            ].forEach(el => el.style.display = "none");

            guideBg.style.display = "none";
        }

        hitPath.addEventListener("pointerenter", showCurveGuides);
        hitPath.addEventListener("pointerleave", hideCurveGuides);

        // Add elements to workspace
        workspace.appendChild(circumferenceGuide);
        workspace.appendChild(horizontalGuide);
        workspace.appendChild(verticalGuide);
        workspace.appendChild(startRadialGuide);
        workspace.appendChild(endRadialGuide);
        workspace.appendChild(angleGuide);

        workspace.appendChild(path);
        workspace.appendChild(guideBg);
        workspace.appendChild(guide);
        workspace.appendChild(hitPath);

        shapes.push(shape);

        updateCurve(shape);
        selectShape(shape);
        applyLiveSymmetry(shape);

        return shape;
    }


    function createEllipseArc(x, y) {
        const color = getNextColor("curve");

        const element = document.createElementNS(SVG_NS, "path");
        const hitPath = document.createElementNS(SVG_NS, "path");
        const centerHorizontalGuide = document.createElementNS(SVG_NS, "line");
        const centerVerticalGuide = document.createElementNS(SVG_NS, "line");
        const startRadialGuide = document.createElementNS(SVG_NS, "line");
        const endRadialGuide = document.createElementNS(SVG_NS, "line");
        const endpointChordGuide = document.createElementNS(SVG_NS, "line");

        const helperGuides = [
            centerHorizontalGuide,
            centerVerticalGuide,
            startRadialGuide,
            endRadialGuide,
            endpointChordGuide
        ];

        const shape = {
            type: "ellipse-arc",
            name: "Ellipse Arc",

            cx: x,
            cy: y,

            rx: 3,
            ry: 2,

            startAngle: Math.PI,
            endAngle: 0,
            rotation: 0,
            sweepFlag: 1,

            color,
            strokeWidth: 2,
            fill: "none",

            hidden: false,
            locked: false,

            element,
            helperGuides,
            hitPath,
            handles: []
        };

        helperGuides.forEach(guide => {
            guide.setAttribute("stroke", "#FBBF24");
            guide.setAttribute("stroke-width", "0.12");
            guide.setAttribute("stroke-dasharray", "0.4 0.3");
            guide.setAttribute("fill", "none");
            guide.setAttribute("pointer-events", "none");
            guide.style.display = "none";
        });
        function showEllipseArcGuides() {
            helperGuides.forEach(guide => {
                guide.style.display = "block";
            });
        }

        function hideEllipseArcGuides() {
            helperGuides.forEach(guide => {
                guide.style.display = "none";
            });
        }

        hitPath.addEventListener("pointerenter", showEllipseArcGuides);
        hitPath.addEventListener("pointerleave", hideEllipseArcGuides);

        element.setAttribute("fill", "none");
        element.setAttribute("stroke", color);
        element.setAttribute("stroke-width", "2");
        element.setAttribute("stroke-linecap", "round");
        element.setAttribute("pointer-events", "none");

        hitPath.setAttribute("fill", "none");
        hitPath.setAttribute("stroke", "transparent");
        hitPath.setAttribute("stroke-width", "3");
        hitPath.setAttribute("stroke-linecap", "round");
        hitPath.setAttribute("pointer-events", "stroke");
        hitPath.classList.add("ellipse-arc-hit-area");

        hitPath.style.cursor = "move";

        helperGuides.forEach(guide => {
            workspace.appendChild(guide);
        });
        workspace.appendChild(element);
        workspace.appendChild(hitPath);

        shapes.push(shape);

        updateEllipseArc(shape);
        selectShape(shape);

        applyLiveSymmetry(shape);

        return shape;
    }
    function getEllipseArcPoint(shape, angle) {
        const rotation = shape.rotation || 0;

        const localX = shape.rx * Math.cos(angle);
        const localY = shape.ry * Math.sin(angle);

        return {
            x: shape.cx +
                localX * Math.cos(rotation) -
                localY * Math.sin(rotation),

            y: shape.cy +
                localX * Math.sin(rotation) +
                localY * Math.cos(rotation)
        };
    }
    function updateEllipseArc(shape) {
        const start = getEllipseArcPoint(shape, shape.startAngle);
        const end = getEllipseArcPoint(shape, shape.endAngle);

        const rotationDegrees =
            (shape.rotation || 0) * 180 / Math.PI;

        // Centre horizontal guide
        shape.helperGuides[0].setAttribute("x1", 0);
        shape.helperGuides[0].setAttribute("y1", shape.cy);
        shape.helperGuides[0].setAttribute("x2", artboardSize);
        shape.helperGuides[0].setAttribute("y2", shape.cy);

        // Centre vertical guide
        shape.helperGuides[1].setAttribute("x1", shape.cx);
        shape.helperGuides[1].setAttribute("y1", 0);
        shape.helperGuides[1].setAttribute("x2", shape.cx);
        shape.helperGuides[1].setAttribute("y2", artboardSize);

        // Start radial guide
        shape.helperGuides[2].setAttribute("x1", shape.cx);
        shape.helperGuides[2].setAttribute("y1", shape.cy);
        shape.helperGuides[2].setAttribute("x2", start.x);
        shape.helperGuides[2].setAttribute("y2", start.y);

        // End radial guide
        shape.helperGuides[3].setAttribute("x1", shape.cx);
        shape.helperGuides[3].setAttribute("y1", shape.cy);
        shape.helperGuides[3].setAttribute("x2", end.x);
        shape.helperGuides[3].setAttribute("y2", end.y);

        // Chord
        shape.helperGuides[4].setAttribute("x1", start.x);
        shape.helperGuides[4].setAttribute("y1", start.y);
        shape.helperGuides[4].setAttribute("x2", end.x);
        shape.helperGuides[4].setAttribute("y2", end.y);


        const sweep = shape.sweepFlag ?? 1;

        let delta = shape.endAngle - shape.startAngle;

        if (sweep === 1) {
            while (delta < 0) delta += Math.PI * 2;
            while (delta >= Math.PI * 2) delta -= Math.PI * 2;
        } else {
            while (delta > 0) delta -= Math.PI * 2;
            while (delta <= -Math.PI * 2) delta += Math.PI * 2;
        }

        const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;


        const d =
            `M ${start.x} ${start.y} ` +
            `A ${shape.rx} ${shape.ry} ${rotationDegrees} ` +
            `${largeArc} ${sweep} ${end.x} ${end.y}`;

        shape.element.setAttribute("d", d);
        shape.hitPath.setAttribute("d", d);

        shape.element.setAttribute("stroke", shape.color);
        shape.element.setAttribute("stroke-width", shape.strokeWidth);

        if (selectedShape === shape) {
            updateEllipseArcHandles(shape);

            if (
                dragging?.shape === shape &&
                dragging.type === "ellipse-arc-handle"
            ) {
                shape.helperGuides.forEach(guide => {
                    guide.style.display = "block";
                });
            }
        }

        bringShapeGuidesToFront(shape);
        updateSVGSource();
        syncSymmetryGroup(shape);
    }

    function createOtherShape(type, x, y) {
        if (type === "curve") return createCurve(x, y);

        const color = getNextColor(type);
        let element;
        const horizontalGuide = document.createElementNS(SVG_NS, "line");
        const verticalGuide = document.createElementNS(SVG_NS, "line");

        function styleHelperGuide(line) {
            line.setAttribute("stroke", "#FBBF24");
            line.setAttribute("stroke-width", "0.12");
            line.setAttribute("stroke-dasharray", "0.4 0.3");
            line.setAttribute("fill", "none");
            line.setAttribute("pointer-events", "none");
            line.style.display = "none";
        }

        styleHelperGuide(horizontalGuide);
        styleHelperGuide(verticalGuide);

        if (type === "circle") {
            element = document.createElementNS(SVG_NS, "circle");
            element.setAttribute("cx", x);
            element.setAttribute("cy", y);
            element.setAttribute("r", "2.5");
            element.setAttribute("stroke", color);
            element.setAttribute("stroke-width", "2");
            element.setAttribute("fill", "none");

        } else if (type === "ellipse") {
            element = document.createElementNS(SVG_NS, "ellipse");
            element.setAttribute("cx", x);
            element.setAttribute("cy", y);
            element.setAttribute("rx", "3");
            element.setAttribute("ry", "2");
            element.setAttribute("stroke", color);
            element.setAttribute("stroke-width", "2");
            element.setAttribute("fill", "none");

        } else if (type === "rectangle") {
            element = document.createElementNS(SVG_NS, "rect");
            element.setAttribute("x", Math.max(0, x - 2.5));
            element.setAttribute("y", Math.max(0, y - 2));
            element.setAttribute("width", "5");
            element.setAttribute("height", "4");
            element.setAttribute("stroke", color);
            element.setAttribute("stroke-width", "2");
            element.setAttribute("fill", "none");

        } else {
            return;
        }


        element.style.cursor = "move";

        workspace.appendChild(horizontalGuide);
        workspace.appendChild(verticalGuide);
        workspace.appendChild(element);

        const shape = {
            type: type,
            name: type === "circle"
                ? "Circle"
                : type === "ellipse"
                    ? "Ellipse"
                    : "Rectangle",
            element: element,
            color: color,
            fill: "none",
            strokeWidth: 2,
            hidden: false,
            locked: false,
            handles: [],
            horizontalGuide: horizontalGuide,
            verticalGuide: verticalGuide
        };

        if (type === "circle") {
            shape.cx = x;
            shape.cy = y;
            shape.radius = 2.5;

        } else if (type === "ellipse") {
            shape.cx = x;
            shape.cy = y;
            shape.rx = 3;
            shape.ry = 2;

        } else {
            shape.x = Math.max(0, x - 2.5);
            shape.y = Math.max(0, y - 2);
            shape.width = 5;
            shape.height = 4;
            shape.cornerRadius = 0;
        }
        function showHelperGuides() {
            horizontalGuide.style.display = "block";
            verticalGuide.style.display = "block";
        }

        function hideHelperGuides() {
            horizontalGuide.style.display = "none";
            verticalGuide.style.display = "none";
        }

        element.addEventListener("pointerenter", showHelperGuides);
        element.addEventListener("pointerleave", hideHelperGuides);

        shapes.push(shape);
        updateSVGSource();
        selectShape(shape);
        applyLiveSymmetry(shape);
        return shape;
    }

    function createPathData(points, curved = false, closePath = true) {
        if (points.length < 2) return "";

        if (!curved) {
            const path = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${formatSVGNumber(p.x)} ${formatSVGNumber(p.y)}`).join(" ");
            return closePath ? `${path} Z` : path;
        }

        if (points.length < 3) {
            const path = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${formatSVGNumber(p.x)} ${formatSVGNumber(p.y)}`).join(" ");
            return closePath ? `${path} Z` : path;
        }

        function midpoint(a, b) {
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        }

        let d = "";
        if (closePath) {
            const firstMid = midpoint(points[points.length - 1], points[0]);
            d = `M ${formatSVGNumber(firstMid.x)} ${formatSVGNumber(firstMid.y)}`;
            points.forEach((point, index) => {
                const next = points[(index + 1) % points.length];
                const mid = midpoint(point, next);
                d += ` Q ${formatSVGNumber(point.x)} ${formatSVGNumber(point.y)} ${formatSVGNumber(mid.x)} ${formatSVGNumber(mid.y)}`;
            });
            return `${d} Z`;
        } else {
            d = `M ${formatSVGNumber(points[0].x)} ${formatSVGNumber(points[0].y)}`;
            for (let i = 1; i < points.length - 1; i++) {
                const mid = midpoint(points[i], points[i + 1]);
                d += ` Q ${formatSVGNumber(points[i].x)} ${formatSVGNumber(points[i].y)} ${formatSVGNumber(mid.x)} ${formatSVGNumber(mid.y)}`;
            }
            const last = points[points.length - 1];
            d += ` L ${formatSVGNumber(last.x)} ${formatSVGNumber(last.y)}`;
            return d;
        }
    }

    function getPathParts(shape) {
        return [
            { points: shape.points, curved: shape.curved || false },
            ...(shape.holes || []).map(hole => {
                if (Array.isArray(hole)) return { points: hole, curved: false };
                return hole;
            })
        ];
    }

    function updatePathShape(shape) {
        if (typeof shape.svgPathData === "string") {
            shape.element.setAttribute("d", shape.svgPathData);
            shape.element.setAttribute("fill", shape.fill || "none");
            shape.element.setAttribute("fill-rule", "evenodd");
            shape.element.setAttribute("stroke", shape.color || "#FFFFFF");
            shape.element.setAttribute("stroke-width", shape.strokeWidth || 2);
            shape.element.setAttribute("stroke-linecap", "round");
            shape.element.setAttribute("stroke-linejoin", "round");
            shape.element.setAttribute("transform",
                `translate(${shape.offsetX || 0} ${shape.offsetY || 0})`
            );
            shape.element.style.cursor = "move";

            // Refresh Bézier control handles during dragging.
            if (
                selectedShape === shape &&
                !shape.hidden &&
                !shape.locked
            ) {
                updatePathHandles(shape);
            }

            updateSVGSource();
            syncSymmetryGroup(shape); syncSymmetryGroup(shape);

            return;
        }
        const hasHoles = shape.holes && shape.holes.length > 0;
        const outerPathData = createPathData(shape.points, shape.curved);

        if (hasHoles) {
            const parts = getPathParts(shape);
            const compoundPathData = parts.map(item => createPathData(item.points, item.curved)).join(" ");

            // shape.element renders the compound fill without stroke (holes are transparent negative space)
            shape.element.setAttribute("d", compoundPathData);
            shape.element.setAttribute("fill", shape.fill || "none");
            shape.element.setAttribute("fill-rule", "evenodd");
            shape.element.setAttribute("stroke", "none");
            shape.element.style.cursor = "move";

            // shape.strokeElement renders the outer boundary stroke only (no outline around holes)
            if (!shape.strokeElement) {
                shape.strokeElement = document.createElementNS(SVG_NS, "path");
                shape.strokeElement.style.pointerEvents = "none";
                if (shape.element.parentNode) {
                    shape.element.parentNode.insertBefore(shape.strokeElement, shape.element.nextSibling);
                }
            }
            shape.strokeElement.setAttribute("d", outerPathData);
            shape.strokeElement.setAttribute("fill", "none");
            shape.strokeElement.setAttribute("stroke", shape.color);
            shape.strokeElement.setAttribute("stroke-width", shape.strokeWidth);
            shape.strokeElement.setAttribute("stroke-linecap", "round");
            shape.strokeElement.setAttribute("stroke-linejoin", "round");
            shape.strokeElement.style.display = shape.hidden ? "none" : "block";
        } else {
            if (shape.strokeElement) {
                shape.strokeElement.remove();
                shape.strokeElement = null;
            }
            shape.element.setAttribute("d", outerPathData);
            shape.element.setAttribute("fill", shape.fill || "none");
            shape.element.setAttribute("fill-rule", "evenodd");
            shape.element.setAttribute("stroke", shape.color);
            shape.element.setAttribute("stroke-width", shape.strokeWidth);
            shape.element.setAttribute("stroke-linecap", "round");
            shape.element.setAttribute("stroke-linejoin", "round");
            shape.element.style.cursor = "move";
        }

        if (selectedShape === shape && !shape.hidden && !shape.locked) {
            updatePathHandles(shape);
        }

        updateSVGSource();
        syncSymmetryGroup(shape);
    }

    function createBezierCurve(x, y) {
        const startX = Math.max(0, x - 3);
        const startY = Math.min(artboardSize, y + 1.5);

        const control1X = Math.max(0, x - 1.5);
        const control1Y = Math.max(0, y - 2.5);

        const control2X = Math.min(artboardSize, x + 1.5);
        const control2Y = Math.max(0, y - 2.5);

        const endX = Math.min(artboardSize, x + 3);
        const endY = Math.min(artboardSize, y + 1.5);

        const d =
            `M ${startX} ${startY} ` +
            `C ${control1X} ${control1Y} ` +
            `${control2X} ${control2Y} ` +
            `${endX} ${endY}`;

        const element = document.createElementNS(SVG_NS, "path");

        const segments = parseSVGPathSegments(d);

        const shape = {
            type: "path",
            name: "Bezier Curve",

            element,

            svgPathData: d,
            svgEditableSegments: segments,
            svgAnchors: buildSVGAnchorMap(segments),

            points: [],
            holes: [],
            curved: false,

            color: getNextColor("path"),
            fill: "none",
            strokeWidth: 2,

            offsetX: 0,
            offsetY: 0,

            hidden: false,
            locked: false,

            handles: []
        };

        workspace.appendChild(element);
        shapes.push(shape);

        updatePathShape(shape);
        selectShape(shape);

        applyLiveSymmetry(shape);

        updateSVGSource();

        return shape;
    }

    function finishPath() {
        if (!pathDrawing || pathDrawing.points.length < 3) {
            if (pathDrawing) {
                pathDrawing.preview.remove();
                pathDrawing = null;
            }
            return;
        }

        beginHistoryAction();

        if (pathDrawing.mode === "cutout") {
            const shape = pathDrawing.shape;
            pathDrawing.preview.remove();

            if (!shape.holes) shape.holes = [];
            shape.holes.push({
                points: [...pathDrawing.points],
                curved: pathDrawing.curved
            });

            // If shape had no fill, ensure fill is active so the cutout creates negative space
            if (!shape.fill || shape.fill === "none") {
                shape.fill = shape.color || "#ffffff";
            }

            updatePathShape(shape);
            pathDrawing = null;
            selectShape(shape);
            commitHistoryAction();
            showToast("Hole cutout added", "success");
            return;
        }

        // Normal Path Mode
        const pathShape = {
            type: "path",
            name: "Path",
            element: pathDrawing.preview,
            points: [...pathDrawing.points],
            holes: [],
            curved: pathDrawing.curved,
            color: getNextColor("path"),
            fill: "none",
            strokeWidth: 2,
            hidden: false,
            locked: false,
            handles: []
        };

        pathDrawing = null;
        updatePathShape(pathShape);
        shapes.push(pathShape);

        selectShape(pathShape);
        applyLiveSymmetry(pathShape);
        commitHistoryAction();
        showToast("Path created", "success");
    }

    // ========================================================================
    // 11. SHAPE HANDLES & INTERACTIVE SELECTION
    // ========================================================================
    function updateEllipseArcHandles(shape) {
        shape.handles?.forEach(handle => handle.remove());
        shape.handles = [];

        if (selectedShape !== shape && !isShapeConnected(shape)) return;

        function makeHandle(x, y, action, color) {
            const hit = document.createElementNS(SVG_NS, "circle");

            hit.setAttribute("cx", x);
            hit.setAttribute("cy", y);
            hit.setAttribute("r", "0.85");
            hit.setAttribute("fill", "transparent");
            hit.setAttribute("pointer-events", "all");
            hit.classList.add("ellipse-arc-handle-hit");
            hit.dataset.action = action;

            const visible = document.createElementNS(SVG_NS, "circle");

            visible.setAttribute("cx", x);
            visible.setAttribute("cy", y);
            visible.setAttribute("r", "0.32");
            visible.setAttribute("fill", color);
            visible.dataset.action = action;
            visible.setAttribute("stroke", "#FFFFFF");
            visible.setAttribute("stroke-width", "0.1");
            visible.setAttribute("pointer-events", "none");

            workspace.appendChild(visible);
            workspace.appendChild(hit);

            shape.handles.push(visible, hit);
        }

        const start = getEllipseArcPoint(shape, shape.startAngle);
        const end = getEllipseArcPoint(shape, shape.endAngle);

        const rxHandle = getEllipseArcPoint(shape, 0);
        const ryHandle = getEllipseArcPoint(shape, Math.PI / 2);

        makeHandle(start.x, start.y, "start", "#60A5FA");
        makeHandle(end.x, end.y, "end", "#60A5FA");

        makeHandle(rxHandle.x, rxHandle.y, "rx", "#10B981");
        makeHandle(ryHandle.x, ryHandle.y, "ry", "#10B981");
    }
    function createHandlesForShape(shape) {
        if (!shape || shape.hidden || shape.locked) return;

        if (shape.type === "line") {
            updateHandles(shape);
        } else if (shape.type === "curve") {
            updateCurveHandles(shape);
        } else if (shape.type === "ellipse-arc") {
            updateEllipseArcHandles(shape);
        } else if (
            shape.type === "circle" ||
            shape.type === "ellipse" ||
            shape.type === "rectangle"
        ) {
            updateBasicShapeHandles(shape);
        } else if (shape.type === "path") {
            updatePathHandles(shape);
        }
    }


    function getSymmetryGroupMembers(shape) {
        if (!shape) return [];

        if (!shape.symmetryGroupId) {
            return [shape];
        }

        return shapes.filter(
            item => item.symmetryGroupId === shape.symmetryGroupId
        );
    }

    function expandSymmetrySelection(selection) {
        const result = new Set();

        selection.forEach(shape => {
            getSymmetryGroupMembers(shape).forEach(member => {
                result.add(member);
            });
        });

        return [...result];
    }

    function getSelectedShapesForDeletion() {
        const selection = selectedShapes.length
            ? selectedShapes
            : selectedShape
                ? [selectedShape]
                : [];

        return expandSymmetrySelection(selection);
    }



    function selectShape(shape, additive = false) {
        if (shape && selectedCustomAxisGroupId) {
            selectedCustomAxisGroupId = null;
            renderCustomMirrorAxes();
        }
        const oldPrimary = selectedShape;

        if (
            oldPrimary &&
            oldPrimary !== shape &&
            !isShapeConnected(oldPrimary)
        ) {
            oldPrimary.handles?.forEach(handle => handle.remove());
            oldPrimary.handles = [];
        }

        const group = getSymmetryGroupMembers(shape);

        if (!additive) {
            selectedShapes = group;
            selectedShape = shape;
        } else {
            const allSelected = group.length > 0 &&
                group.every(member => selectedShapes.includes(member));

            if (allSelected) {
                selectedShapes = selectedShapes.filter(
                    member => !group.includes(member)
                );

                if (group.includes(selectedShape)) {
                    selectedShape = selectedShapes.at(-1) || null;
                }
            } else {
                group.forEach(member => {
                    if (!selectedShapes.includes(member)) {
                        selectedShapes.push(member);
                    }
                });

                selectedShape = shape;
            }
        }

        shapes.forEach(item => {
            if (item.element) {
                item.element.classList.toggle(
                    "is-selected",
                    selectedShapes.includes(item)
                );
            }
        });

        if (selectedShape && !selectedShape.hidden && !selectedShape.locked) {
            createHandlesForShape(selectedShape);
        }

        updateMeasurementPanel();
        updatePropertiesPanel();
        renderLayers();
        bringHandlesToFront();
        refreshConnectionHandles();
    }


    function bringHandlesToFront() {
        shapes.forEach(shape => {
            shape.handles?.forEach(h => workspace.appendChild(h));
        });
        if (gridHoverMarker) workspace.appendChild(gridHoverMarker);
    }

    // Line Handles
    function updateHandles(shape) {
        if (shape.type !== "line") return;

        const points = [
            { x: shape.x1, y: shape.y1, end: "start" },
            { x: shape.x2, y: shape.y2, end: "end" }
        ];

        // If handles already exist, update their positions only.
        if (shape.handles?.length) {
            shape.handles.forEach(el => {
                const point = points.find(p => p.end === el.dataset.end);
                if (!point) return;

                el.setAttribute("cx", point.x);
                el.setAttribute("cy", point.y);
            });

            return;
        }

        shape.handles = [];

        points.forEach(pt => {
            const hoverBg = document.createElementNS(SVG_NS, "circle");
            hoverBg.setAttribute("cx", pt.x);
            hoverBg.setAttribute("cy", pt.y);
            hoverBg.setAttribute("r", "0.85");
            hoverBg.setAttribute("fill", "#64748B");
            hoverBg.setAttribute("pointer-events", "none");
            hoverBg.style.display = "none";
            hoverBg.dataset.end = pt.end;

            const hitArea = document.createElementNS(SVG_NS, "circle");
            hitArea.setAttribute("cx", pt.x);
            hitArea.setAttribute("cy", pt.y);
            hitArea.setAttribute("r", "0.95");
            hitArea.setAttribute("fill", "transparent");
            hitArea.setAttribute("pointer-events", "all");
            hitArea.classList.add("edit-hit-area");
            hitArea.dataset.end = pt.end;

            const handle = document.createElementNS(SVG_NS, "circle");
            handle.setAttribute("cx", pt.x);
            handle.setAttribute("cy", pt.y);
            handle.setAttribute("r", "0.32");
            handle.setAttribute("fill", "#10131a");
            handle.setAttribute("stroke", "#FFFFFF");
            handle.setAttribute("stroke-width", "0.1");
            handle.setAttribute("pointer-events", "none");
            handle.classList.add("edit-handle");
            handle.dataset.end = pt.end;

            hitArea.addEventListener("pointerenter", () => {
                hoverBg.style.display = "block";
                handle.setAttribute("r", "0.42");
            });

            hitArea.addEventListener("pointerleave", () => {
                handle.setAttribute("r", "0.32");

                if (dragging?.shape !== shape || dragging?.end !== pt.end) {
                    hoverBg.style.display = "none";
                }
            });

            workspace.appendChild(hoverBg);
            workspace.appendChild(handle);
            workspace.appendChild(hitArea);

            shape.handles.push(hoverBg, handle, hitArea);
        });
    }

    // Curve Handles (Restored Complete Original 4-Handle Circular-Arc Model)
    function updateCurveHandles(shape) {
        shape.handles?.forEach(el => el.remove());
        shape.handles = [];
        if (
            shape.type !== "curve" ||
            (selectedShape !== shape && !isShapeConnected(shape))
        ) return;

        function makeHandle(x, y, action, color, radius = 0.32) {
            const hoverBg = document.createElementNS(SVG_NS, "circle");
            hoverBg.dataset.action = action;
            hoverBg.setAttribute("cx", x);
            hoverBg.setAttribute("cy", y);
            hoverBg.setAttribute("r", "1.05");
            hoverBg.setAttribute("fill", "#64748B");
            hoverBg.setAttribute("pointer-events", "none");
            hoverBg.style.display = "none";

            const hitArea = document.createElementNS(SVG_NS, "circle");
            hitArea.setAttribute("cx", x);
            hitArea.setAttribute("cy", y);
            hitArea.setAttribute("r", "0.65");
            hitArea.setAttribute("fill", "transparent");
            hitArea.setAttribute("stroke", "transparent");
            hitArea.setAttribute("stroke-width", "0.5");
            hitArea.setAttribute("pointer-events", "all");
            hitArea.classList.add("curve-hit-area");
            hitArea.dataset.action = action;

            const handle = document.createElementNS(SVG_NS, "circle");
            handle.dataset.action = action;
            handle.setAttribute("cx", x);
            handle.setAttribute("cy", y);
            handle.setAttribute("r", radius);
            handle.setAttribute("fill", color);
            handle.setAttribute("stroke", "#FFFFFF");
            handle.setAttribute("stroke-width", "0.1");
            handle.setAttribute("pointer-events", "none");

            hitArea.addEventListener("pointerenter", () => hoverBg.style.display = "block");
            hitArea.addEventListener("pointerleave", () => hoverBg.style.display = "none");

            workspace.appendChild(hoverBg);
            workspace.appendChild(handle);
            workspace.appendChild(hitArea);
            shape.handles.push(hoverBg, handle, hitArea);
        }

        let delta = shape.endAngle - shape.startAngle;
        while (delta < 0) delta += Math.PI * 2;
        while (delta >= Math.PI * 2) delta -= Math.PI * 2;

        // 1. Start endpoint handle (A)
        const startX = shape.cx + shape.radius * Math.cos(shape.startAngle);
        const startY = shape.cy + shape.radius * Math.sin(shape.startAngle);
        makeHandle(startX, startY, "start", "#60A5FA");

        // 2. End endpoint handle (B)
        const endX = shape.cx + shape.radius * Math.cos(shape.endAngle);
        const endY = shape.cy + shape.radius * Math.sin(shape.endAngle);
        makeHandle(endX, endY, "end", "#60A5FA");

        // 3. Rotate around B handle (at 25% arc)
        const angleB = shape.startAngle + delta * 0.25;
        const bX = shape.cx + shape.radius * Math.cos(angleB);
        const bY = shape.cy + shape.radius * Math.sin(angleB);
        makeHandle(bX, bY, "rotate-b", "#FBBF24");

        // 4. Rotate around A handle (at 75% arc)
        const angleA = shape.startAngle + delta * 0.75;
        const aX = shape.cx + shape.radius * Math.cos(angleA);
        const aY = shape.cy + shape.radius * Math.sin(angleA);
        makeHandle(aX, aY, "rotate-a", "#FBBF24");

        // 5. Radius handle (green handle at imaginary circle centre)
        makeHandle(shape.cx, shape.cy, "radius", "#10B981", 0.36);
    }
    function moveCurveHandles(shape) {
        if (shape.type !== "curve" || selectedShape !== shape) return;

        let delta = shape.endAngle - shape.startAngle;

        while (delta < 0) delta += Math.PI * 2;
        while (delta >= Math.PI * 2) delta -= Math.PI * 2;

        const positions = {
            start: {
                x: shape.cx + shape.radius * Math.cos(shape.startAngle),
                y: shape.cy + shape.radius * Math.sin(shape.startAngle)
            },

            end: {
                x: shape.cx + shape.radius * Math.cos(shape.endAngle),
                y: shape.cy + shape.radius * Math.sin(shape.endAngle)
            },

            "rotate-b": {
                x: shape.cx + shape.radius * Math.cos(shape.startAngle + delta * 0.25),
                y: shape.cy + shape.radius * Math.sin(shape.startAngle + delta * 0.25)
            },

            "rotate-a": {
                x: shape.cx + shape.radius * Math.cos(shape.startAngle + delta * 0.75),
                y: shape.cy + shape.radius * Math.sin(shape.startAngle + delta * 0.75)
            },

            radius: {
                x: shape.cx,
                y: shape.cy
            }
        };

        shape.handles.forEach(element => {
            const position = positions[element.dataset.action];

            if (!position) return;

            element.setAttribute("cx", position.x);
            element.setAttribute("cy", position.y);
        });
    }

    // Basic Shape Handles (Circle & Rectangle)
    function updateBasicShapeHandles(shape) {
        shape.handles?.forEach(h => h.remove());
        shape.handles = [];
        if (selectedShape !== shape && !isShapeConnected(shape)) return;

        function makeHandle(x, y, action) {
            const hit = document.createElementNS(SVG_NS, "circle");
            hit.setAttribute("cx", x);
            hit.setAttribute("cy", y);
            hit.setAttribute("r", "0.85");
            hit.setAttribute("fill", "transparent");
            hit.setAttribute("pointer-events", "all");
            hit.classList.add("basic-hit-area");
            hit.dataset.action = action;

            const visible = document.createElementNS(SVG_NS, "circle");
            visible.setAttribute("cx", x);
            visible.setAttribute("cy", y);
            visible.setAttribute("r", "0.32");
            visible.setAttribute("fill", "#10131a");
            visible.dataset.action = action;
            visible.setAttribute("stroke", "#FFFFFF");
            visible.setAttribute("stroke-width", "0.1");
            visible.setAttribute("pointer-events", "none");

            workspace.appendChild(visible);
            workspace.appendChild(hit);
            shape.handles.push(visible, hit);
        }

        if (shape.type === "circle") {
            makeHandle(shape.cx + shape.radius, shape.cy, "radius");

        } else if (shape.type === "ellipse") {
            // Horizontal radius handle
            makeHandle(shape.cx + shape.rx, shape.cy, "rx");

            // Vertical radius handle
            makeHandle(shape.cx, shape.cy + shape.ry, "ry");

        } else if (shape.type === "rectangle") {
            const x = shape.x;
            const y = shape.y;
            const w = shape.width;
            const h = shape.height;

            makeHandle(x, y, "nw");
            makeHandle(x + w / 2, y, "n");
            makeHandle(x + w, y, "ne");
            makeHandle(
                x + (shape.cornerRadius || 0),
                y,
                "corner-radius"
            );
            makeHandle(x + w, y + h / 2, "e");
            makeHandle(x + w, y + h, "se");
            makeHandle(x + w / 2, y + h, "s");
            makeHandle(x, y + h, "sw");
            makeHandle(x, y + h / 2, "w");
        }
    }
    function cloneSVGSegments(segments) {
        return segments.map(segment => ({ ...segment }));
    }

    function moveSVGAnchor(shape, anchorId, dx, dy) {
        shape.svgEditableSegments.forEach(segment => {
            if (segment.startAnchorId === anchorId) {
                segment.x1 += dx;
                segment.y1 += dy;

                if (segment.type === "cubic" || segment.type === "smooth-cubic") {
                    segment.cx1 += dx;
                    segment.cy1 += dy;
                } else if (
                    segment.type === "quadratic" ||
                    segment.type === "smooth-quadratic"
                ) {
                    segment.cx += dx;
                    segment.cy += dy;
                }
            }

            if (segment.endAnchorId === anchorId) {
                segment.x += dx;
                segment.y += dy;

                if (segment.type === "cubic" || segment.type === "smooth-cubic") {
                    segment.cx2 += dx;
                    segment.cy2 += dy;
                } else if (
                    segment.type === "quadratic" ||
                    segment.type === "smooth-quadratic"
                ) {
                    segment.cx += dx;
                    segment.cy += dy;
                }
            }
        });
    }



    function serializeSVGSegments(segments) {
        const n = value => formatSVGNumber(value);
        const output = [];

        segments.forEach(segment => {
            // A move command starts a new subpath.
            if (segment.type === "move") {
                output.push(`M ${n(segment.x)} ${n(segment.y)}`);
                return;
            }

            switch (segment.type) {
                case "line":
                    output.push(`L ${n(segment.x)} ${n(segment.y)}`);
                    break;

                case "cubic":
                case "smooth-cubic":
                    output.push(
                        `C ${n(segment.cx1)} ${n(segment.cy1)} ` +
                        `${n(segment.cx2)} ${n(segment.cy2)} ` +
                        `${n(segment.x)} ${n(segment.y)}`
                    );
                    break;

                case "quadratic":
                case "smooth-quadratic":
                    output.push(
                        `Q ${n(segment.cx)} ${n(segment.cy)} ` +
                        `${n(segment.x)} ${n(segment.y)}`
                    );
                    break;

                case "arc":
                    output.push(
                        `A ${n(segment.rx)} ${n(segment.ry)} ` +
                        `${n(segment.rotation)} ${segment.largeArc} ` +
                        `${segment.sweep} ${n(segment.x)} ${n(segment.y)}`
                    );
                    break;

                case "close":
                    output.push("Z");
                    break;
            }
        });

        return output.join(" ");
    }


    // Path Vertex Handles (Allows Direct Vertex Editing on Canvas)

    function updatePathHandles(shape) {
        shape.handles?.forEach(h => h.remove());
        shape.handles = [];

        if (
            shape.type !== "path" ||
            (selectedShape !== shape && !isShapeConnected(shape))
        ) return;

        // Imported SVG path: render one handle per unique anchor.
        if (Array.isArray(shape.svgEditableSegments)) {
            shape.svgAnchors ||= buildSVGAnchorMap(shape.svgEditableSegments);


            shape.svgAnchors.forEach(anchor => {
                const x = anchor.x + (shape.offsetX || 0);
                const y = anchor.y + (shape.offsetY || 0);

                const hit = document.createElementNS(SVG_NS, "circle");
                hit.setAttribute("cx", x);
                hit.setAttribute("cy", y);
                hit.setAttribute("r", "0.8");
                hit.setAttribute("fill", "transparent");
                hit.setAttribute("pointer-events", "all");
                hit.classList.add("svg-anchor-hit-area");
                hit.dataset.anchorId = anchor.id;

                const visible = document.createElementNS(SVG_NS, "circle");
                visible.setAttribute("cx", x);
                visible.setAttribute("cy", y);
                visible.setAttribute("r", "0.28");
                visible.setAttribute("fill", "#818CF8");
                visible.dataset.anchorId = anchor.id;
                visible.setAttribute("stroke", "#FFFFFF");
                visible.setAttribute("stroke-width", "0.08");
                visible.setAttribute("pointer-events", "none");

                workspace.appendChild(visible);
                workspace.appendChild(hit);

                shape.handles.push(visible, hit);
            });


            // Draw Bézier control-point handles.
            shape.svgEditableSegments.forEach(segment => {
                const controls = [];

                if (
                    segment.type === "cubic" ||
                    segment.type === "smooth-cubic"
                ) {
                    controls.push(
                        { x: "cx1", y: "cy1", anchorX: "x1", anchorY: "y1" },
                        { x: "cx2", y: "cy2", anchorX: "x", anchorY: "y" }
                    );
                } else if (
                    segment.type === "quadratic" ||
                    segment.type === "smooth-quadratic"
                ) {
                    controls.push(
                        { x: "cx", y: "cy", anchorX: "x1", anchorY: "y1" }
                    );
                }

                controls.forEach(control => {
                    const cx = segment[control.x] + (shape.offsetX || 0);
                    const cy = segment[control.y] + (shape.offsetY || 0);

                    const ax = segment[control.anchorX] + (shape.offsetX || 0);
                    const ay = segment[control.anchorY] + (shape.offsetY || 0);

                    const guide = document.createElementNS(SVG_NS, "line");
                    guide.setAttribute("x1", ax);
                    guide.setAttribute("y1", ay);
                    guide.setAttribute("x2", cx);
                    guide.setAttribute("y2", cy);
                    guide.setAttribute("stroke", "#64748B");
                    guide.setAttribute("stroke-width", "0.08");
                    guide.setAttribute("pointer-events", "none");

                    const visible = document.createElementNS(SVG_NS, "circle");
                    visible.setAttribute("cx", cx);
                    visible.setAttribute("cy", cy);
                    visible.setAttribute("r", "0.22");
                    visible.setAttribute("fill", "#FBBF24");
                    visible.setAttribute("stroke", "#FFFFFF");
                    visible.setAttribute("stroke-width", "0.07");
                    visible.setAttribute("pointer-events", "none");

                    const hit = document.createElementNS(SVG_NS, "circle");
                    hit.setAttribute("cx", cx);
                    hit.setAttribute("cy", cy);
                    hit.setAttribute("r", "0.75");
                    hit.setAttribute("fill", "transparent");
                    hit.setAttribute("pointer-events", "all");
                    hit.classList.add("svg-control-hit-area");

                    hit.dataset.segmentId = segment.id;
                    hit.dataset.controlX = control.x;
                    hit.dataset.controlY = control.y;

                    workspace.appendChild(guide);
                    workspace.appendChild(visible);
                    workspace.appendChild(hit);

                    shape.handles.push(guide, visible, hit);
                });
            });


            return;
        }

        // Existing point-based path handles
        function makeVertexHandle(pt, vertexIndex, holeIndex = -1) {
            const hit = document.createElementNS(SVG_NS, "circle");
            hit.setAttribute("cx", pt.x);
            hit.setAttribute("cy", pt.y);
            hit.setAttribute("r", "0.75");
            hit.setAttribute("fill", "transparent");
            hit.setAttribute("pointer-events", "all");
            hit.classList.add("path-vertex-hit-area");
            hit.dataset.vertexIndex = vertexIndex;
            hit.dataset.holeIndex = holeIndex;

            const visible = document.createElementNS(SVG_NS, "circle");
            visible.setAttribute("cx", pt.x);
            visible.setAttribute("cy", pt.y);
            visible.setAttribute("r", "0.26");
            visible.setAttribute("fill", holeIndex === -1 ? "#818CF8" : "#F472B6");
            visible.dataset.vertexIndex = vertexIndex;
            visible.dataset.holeIndex = holeIndex;
            visible.setAttribute("stroke", "#FFFFFF");
            visible.setAttribute("stroke-width", "0.08");
            visible.setAttribute("pointer-events", "none");

            workspace.appendChild(visible);
            workspace.appendChild(hit);
            shape.handles.push(visible, hit);
        }

        shape.points.forEach((pt, idx) => makeVertexHandle(pt, idx, -1));

        (shape.holes || []).forEach((hole, hIdx) => {
            const pts = Array.isArray(hole) ? hole : hole.points;
            pts.forEach((pt, pIdx) => makeVertexHandle(pt, pIdx, hIdx));
        });
    }


    // Updates Geometry for Line, Curve, Basic

    function updateLine(shape) {
        const elements = [
            shape.element,
            shape.hoverBg,
            shape.guideBg,
            shape.guide,
            shape.hitLine
        ];

        elements.forEach(el => {
            if (!el) return;

            el.setAttribute("x1", shape.x1);
            el.setAttribute("y1", shape.y1);
            el.setAttribute("x2", shape.x2);
            el.setAttribute("y2", shape.y2);
        });

        // Calculate line midpoint
        const midX = (shape.x1 + shape.x2) / 2;
        const midY = (shape.y1 + shape.y2) / 2;

        // Fixed horizontal guide
        shape.horizontalGuide.setAttribute("x1", 0);
        shape.horizontalGuide.setAttribute("y1", midY);
        shape.horizontalGuide.setAttribute("x2", artboardSize);
        shape.horizontalGuide.setAttribute("y2", midY);

        // Fixed vertical guide
        shape.verticalGuide.setAttribute("x1", midX);
        shape.verticalGuide.setAttribute("y1", 0);
        shape.verticalGuide.setAttribute("x2", midX);
        shape.verticalGuide.setAttribute("y2", artboardSize);

        // Calculate line direction
        const angle = Math.atan2(
            shape.y2 - shape.y1,
            shape.x2 - shape.x1
        );

        // Length of rotating guides
        const length = artboardSize * 1.5;

        // Parallel guide
        const dx = Math.cos(angle) * length / 2;
        const dy = Math.sin(angle) * length / 2;

        shape.alignedGuide.setAttribute("x1", midX - dx);
        shape.alignedGuide.setAttribute("y1", midY - dy);
        shape.alignedGuide.setAttribute("x2", midX + dx);
        shape.alignedGuide.setAttribute("y2", midY + dy);

        // Perpendicular guide
        const px = Math.cos(angle + Math.PI / 2) * length / 2;
        const py = Math.sin(angle + Math.PI / 2) * length / 2;

        shape.perpendicularGuide.setAttribute("x1", midX - px);
        shape.perpendicularGuide.setAttribute("y1", midY - py);
        shape.perpendicularGuide.setAttribute("x2", midX + px);
        shape.perpendicularGuide.setAttribute("y2", midY + py);

        if (selectedShape === shape) {
            updateHandles(shape);
        }

        updateSVGSource();
        shape.element?.setAttribute("stroke", shape.color);
        syncSymmetryGroup(shape);
    }


    function snapAngle(angle) {
        const step = Math.PI / 180; // 1 degree
        return Math.round(angle / step) * step;
    }

    function bringShapeGuidesToFront(shape) {
        if (!shape) return;

        let guides = [];

        if (shape.type === "curve") {
            guides = [
                shape.circumferenceGuide,
                shape.horizontalGuide,
                shape.verticalGuide,
                shape.angleGuide,
                shape.startRadialGuide,
                shape.endRadialGuide
            ];
        } else if (
            shape.type === "circle" ||
            shape.type === "ellipse" ||
            shape.type === "rectangle"
        ) {
            guides = [
                shape.horizontalGuide,
                shape.verticalGuide
            ];
        } else if (shape.type === "ellipse-arc") {
            guides = shape.helperGuides || [];
        }

        guides.forEach(guide => {
            if (guide) workspace.appendChild(guide);
        });
    }
    function updateCurve(shape) {
        const startX = shape.cx + shape.radius * Math.cos(shape.startAngle);
        const startY = shape.cy + shape.radius * Math.sin(shape.startAngle);

        const endX = shape.cx + shape.radius * Math.cos(shape.endAngle);
        const endY = shape.cy + shape.radius * Math.sin(shape.endAngle);

        const sweep = shape.sweepFlag ?? 1;

        let delta = shape.endAngle - shape.startAngle;

        if (sweep === 1) {
            while (delta < 0) delta += Math.PI * 2;
            while (delta >= Math.PI * 2) delta -= Math.PI * 2;
        } else {
            while (delta > 0) delta -= Math.PI * 2;
            while (delta <= -Math.PI * 2) delta += Math.PI * 2;
        }

        const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;

        const curvePath =
            `M ${startX} ${startY} A ${shape.radius} ${shape.radius} 0 ${largeArc} ${sweep} ${endX} ${endY}`;

        // Main curve
        shape.element.setAttribute("d", curvePath);
        shape.element.setAttribute("stroke-width", shape.strokeWidth);

        shape.guideBg.setAttribute("d", curvePath);
        shape.guide.setAttribute("d", curvePath);
        shape.hitPath.setAttribute("d", curvePath);

        // Full circumference
        shape.circumferenceGuide.setAttribute("cx", shape.cx);
        shape.circumferenceGuide.setAttribute("cy", shape.cy);
        shape.circumferenceGuide.setAttribute("r", shape.radius);

        // Full-length horizontal centerline
        shape.horizontalGuide.setAttribute("x1", 0);
        shape.horizontalGuide.setAttribute("y1", shape.cy);
        shape.horizontalGuide.setAttribute("x2", artboardSize);
        shape.horizontalGuide.setAttribute("y2", shape.cy);

        // Full-length vertical centerline
        shape.verticalGuide.setAttribute("x1", shape.cx);
        shape.verticalGuide.setAttribute("y1", 0);
        shape.verticalGuide.setAttribute("x2", shape.cx);
        shape.verticalGuide.setAttribute("y2", artboardSize);

        // Radial line to start endpoint
        shape.startRadialGuide.setAttribute("x1", shape.cx);
        shape.startRadialGuide.setAttribute("y1", shape.cy);
        shape.startRadialGuide.setAttribute("x2", startX);
        shape.startRadialGuide.setAttribute("y2", startY);

        // Radial line to end endpoint
        shape.endRadialGuide.setAttribute("x1", shape.cx);
        shape.endRadialGuide.setAttribute("y1", shape.cy);
        shape.endRadialGuide.setAttribute("x2", endX);
        shape.endRadialGuide.setAttribute("y2", endY);

        // Existing active angle guide
        const activeAngle =
            dragging?.shape === shape && dragging.action === "rotate-a"
                ? shape.startAngle
                : shape.endAngle;

        shape.angleGuide.setAttribute("x1", shape.cx);
        shape.angleGuide.setAttribute("y1", shape.cy);
        shape.angleGuide.setAttribute(
            "x2",
            shape.cx + shape.radius * Math.cos(activeAngle)
        );
        shape.angleGuide.setAttribute(
            "y2",
            shape.cy + shape.radius * Math.sin(activeAngle)
        );

        // Radius indicator and label
        const radiusAngle = (shape.startAngle + shape.endAngle) / 2;

        const radiusEndX = shape.cx + shape.radius * Math.cos(radiusAngle);
        const radiusEndY = shape.cy + shape.radius * Math.sin(radiusAngle);


        if (selectedShape === shape) {
            moveCurveHandles(shape);
        }

        bringShapeGuidesToFront(shape);
        updateSVGSource();
        syncSymmetryGroup(shape);
    }

    function updateBasicShape(shape) {
        shape.element.setAttribute("fill", shape.fill || "none");
        shape.element.setAttribute("stroke", shape.color);
        shape.element.setAttribute("stroke-width", shape.strokeWidth);

        if (shape.type === "circle") {
            shape.element.setAttribute("cx", shape.cx);
            shape.element.setAttribute("cy", shape.cy);
            shape.element.setAttribute("r", shape.radius);
        } else if (shape.type === "ellipse") {
            shape.element.setAttribute("cx", shape.cx);
            shape.element.setAttribute("cy", shape.cy);
            shape.element.setAttribute("rx", shape.rx);
            shape.element.setAttribute("ry", shape.ry);
        } else if (shape.type === "rectangle") {
            shape.element.setAttribute("x", shape.x);
            shape.element.setAttribute("y", shape.y);
            shape.element.setAttribute("width", shape.width);
            shape.element.setAttribute("height", shape.height);
            shape.element.setAttribute("rx", shape.cornerRadius || 0);
            shape.element.setAttribute("ry", shape.cornerRadius || 0);
        }
        // Update helper gridlines
        let centerX;
        let centerY;

        if (shape.type === "circle" || shape.type === "ellipse") {
            centerX = shape.cx;
            centerY = shape.cy;
        } else {
            centerX = shape.x + shape.width / 2;
            centerY = shape.y + shape.height / 2;
        }

        shape.horizontalGuide.setAttribute("x1", 0);
        shape.horizontalGuide.setAttribute("y1", centerY);
        shape.horizontalGuide.setAttribute("x2", artboardSize);
        shape.horizontalGuide.setAttribute("y2", centerY);

        shape.verticalGuide.setAttribute("x1", centerX);
        shape.verticalGuide.setAttribute("y1", 0);
        shape.verticalGuide.setAttribute("x2", centerX);
        shape.verticalGuide.setAttribute("y2", artboardSize);

        if (selectedShape === shape && !shape.hidden && !shape.locked) {
            updateBasicShapeHandles(shape);
        }
        bringShapeGuidesToFront(shape);
        updateSVGSource();
        syncSymmetryGroup(shape);
    }

    // ========================================================================
    // 12. SNAPPING & ALIGNMENT GUIDES
    // ========================================================================
    function getShapeEndpoints(shape) {
        if (!shape || shape.hidden || shape.locked) return [];

        const handles = [];

        function add(x, y, end) {
            if (Number.isFinite(x) && Number.isFinite(y)) {
                handles.push({ x, y, shape, end });
            }
        }

        // LINE
        if (shape.type === "line") {
            add(shape.x1, shape.y1, "start");
            add(shape.x2, shape.y2, "end");
        }

        // CIRCULAR CURVE
        else if (shape.type === "curve") {
            const delta = ((shape.endAngle - shape.startAngle) + Math.PI * 2)
                % (Math.PI * 2);

            add(
                shape.cx + shape.radius * Math.cos(shape.startAngle),
                shape.cy + shape.radius * Math.sin(shape.startAngle),
                "start"
            );

            add(
                shape.cx + shape.radius * Math.cos(shape.endAngle),
                shape.cy + shape.radius * Math.sin(shape.endAngle),
                "end"
            );

            // Rotation handles
            add(
                shape.cx + shape.radius * Math.cos(shape.startAngle + delta * 0.75),
                shape.cy + shape.radius * Math.sin(shape.startAngle + delta * 0.75),
                "rotate-a"
            );

            add(
                shape.cx + shape.radius * Math.cos(shape.startAngle + delta * 0.25),
                shape.cy + shape.radius * Math.sin(shape.startAngle + delta * 0.25),
                "rotate-b"
            );

            // Radius handle
            add(shape.cx, shape.cy, "radius");
        }

        // CIRCLE
        else if (shape.type === "circle") {
            add(shape.cx + shape.radius, shape.cy, "radius");
        }

        // ELLIPSE
        else if (shape.type === "ellipse") {
            add(shape.cx + shape.rx, shape.cy, "rx");
            add(shape.cx, shape.cy + shape.ry, "ry");
        }

        // ELLIPSE ARC
        else if (shape.type === "ellipse-arc") {
            add(
                shape.cx + shape.rx * Math.cos(shape.startAngle),
                shape.cy + shape.ry * Math.sin(shape.startAngle),
                "start"
            );

            add(
                shape.cx + shape.rx * Math.cos(shape.endAngle),
                shape.cy + shape.ry * Math.sin(shape.endAngle),
                "end"
            );

            add(shape.cx, shape.cy - shape.ry, "rx");
            add(shape.cx, shape.cy + shape.ry, "ry");
        }

        // RECTANGLE
        else if (shape.type === "rectangle") {
            const x = shape.x;
            const y = shape.y;
            const w = shape.width;
            const h = shape.height;

            add(x, y, "nw");
            add(x + w / 2, y, "n");
            add(x + w, y, "ne");

            add(x + (shape.cornerRadius || 0), y, "corner-radius");

            add(x + w, y + h / 2, "e");
            add(x + w, y + h, "se");
            add(x + w / 2, y + h, "s");
            add(x, y + h, "sw");
            add(x, y + h / 2, "w");
        }

        // NORMAL PATH + IMPORTED SVG PATH
        else if (shape.type === "path") {
            // Normal editable path vertices
            (shape.points || []).forEach((point, index) => {
                add(point.x, point.y, `v_${index}`);
            });

            // Hole vertices
            (shape.holes || []).forEach((hole, holeIndex) => {
                const points = Array.isArray(hole) ? hole : hole.points;

                (points || []).forEach((point, pointIndex) => {
                    add(point.x, point.y, `h_${holeIndex}_${pointIndex}`);
                });
            });

            // Imported SVG editable anchors
            (shape.svgAnchors || []).forEach(anchor => {
                add(
                    anchor.x + (shape.offsetX || 0),
                    anchor.y + (shape.offsetY || 0),
                    `svg_${anchor.id}`
                );
            });
        }

        return handles;
    }

    // =====================================
    // SNAP TARGET HANDLE COLOUR
    // =====================================

    let activeSnapTargetVisual = null;

    // =====================================
    // PERSISTENT HANDLE CONNECTIONS
    // =====================================

    function ensureShapeId(shape) {
        if (!shape.id) {
            shape.id = crypto.randomUUID();
        }

        return shape.id;
    }

    function isShapeConnected(shape) {
        if (!shape?.id) return false;

        return connections.some(connection =>
            connection.a.shapeId === shape.id ||
            connection.b.shapeId === shape.id
        );
    }

    function isHandleConnected(ref) {
        return connections.some(connection =>
            (
                connection.a.shapeId === ref.shapeId &&
                connection.a.handle === ref.handle
            ) ||
            (
                connection.b.shapeId === ref.shapeId &&
                connection.b.handle === ref.handle
            )
        );
    }

    function removeConnectionForHandle(ref) {
        const previousLength = connections.length;

        connections = connections.filter(connection =>
            !(
                connection.a.shapeId === ref.shapeId &&
                connection.a.handle === ref.handle
            ) &&
            !(
                connection.b.shapeId === ref.shapeId &&
                connection.b.handle === ref.handle
            )
        );

        if (connections.length !== previousLength) {
            refreshConnectionHandles();
        }
    }

    function prepareHandleDrag(shape, handle) {
        const ref = {
            shapeId: ensureShapeId(shape),
            handle
        };

        // Moving a connected handle starts by disconnecting it.
        // It can connect to another handle when released.
        removeConnectionForHandle(ref);

        if (dragging) {
            dragging.sourceHandle = ref;
        }
    }

    function addHandleConnection(refA, refB) {
        if (!refA || !refB) return;

        // A handle cannot connect to itself.
        if (
            refA.shapeId === refB.shapeId &&
            refA.handle === refB.handle
        ) {
            return;
        }

        // One-to-one rule:
        // Remove any previous connection belonging to either handle.
        removeConnectionForHandle(refA);
        removeConnectionForHandle(refB);

        connections.push({
            a: { ...refA },
            b: { ...refB }
        });

        refreshConnectionHandles();
    }

    function refreshConnectionHandles() {
        // Keep actual SVG handles available for connected shapes,
        // even when those shapes are no longer selected.
        shapes.forEach(shape => {
            if (!isShapeConnected(shape)) {
                if (shape !== selectedShape) {
                    shape.handles?.forEach(handle => handle.remove());
                    shape.handles = [];
                }

                return;
            }

            if (!shape.hidden && !shape.locked && !shape.handles?.length) {
                createHandlesForShape(shape);
            }
        });

        // Restore each visible handle's original colour first.
        shapes.forEach(shape => {
            shape.handles?.forEach(handle => {
                if (
                    handle.tagName?.toLowerCase() === "circle" &&
                    handle.hasAttribute("stroke") &&
                    handle.dataset.originalFill !== undefined
                ) {
                    handle.setAttribute("fill", handle.dataset.originalFill);
                }
            });
        });

        // Then colour both ends of every connection red.
        connections.forEach(connection => {
            const pairs = [connection.a, connection.b];

            pairs.forEach(ref => {
                const shape = shapes.find(item => item.id === ref.shapeId);
                if (!shape || shape.hidden || shape.locked) return;

                const visibleHandle = findVisibleSnapHandle({
                    shape,
                    end: ref.handle
                });

                if (!visibleHandle) return;

                if (visibleHandle.dataset.originalFill === undefined) {
                    visibleHandle.dataset.originalFill =
                        visibleHandle.getAttribute("fill") || "#10131a";
                }

                visibleHandle.setAttribute("fill", "#EF4444");
            });
        });

        bringHandlesToFront();
    }// =====================================
    // PERSISTENT HANDLE CONNECTIONS
    // =====================================

    function ensureShapeId(shape) {
        if (!shape.id) {
            shape.id = crypto.randomUUID();
        }

        return shape.id;
    }

    function isShapeConnected(shape) {
        if (!shape?.id) return false;

        return connections.some(connection =>
            connection.a.shapeId === shape.id ||
            connection.b.shapeId === shape.id
        );
    }

    function isHandleConnected(ref) {
        return connections.some(connection =>
            (
                connection.a.shapeId === ref.shapeId &&
                connection.a.handle === ref.handle
            ) ||
            (
                connection.b.shapeId === ref.shapeId &&
                connection.b.handle === ref.handle
            )
        );
    }

    function removeConnectionForHandle(ref) {
        const previousLength = connections.length;

        connections = connections.filter(connection =>
            !(
                connection.a.shapeId === ref.shapeId &&
                connection.a.handle === ref.handle
            ) &&
            !(
                connection.b.shapeId === ref.shapeId &&
                connection.b.handle === ref.handle
            )
        );

        if (connections.length !== previousLength) {
            refreshConnectionHandles();
        }
    }

    function prepareHandleDrag(shape, handle) {
        const ref = {
            shapeId: ensureShapeId(shape),
            handle
        };

        // Moving a connected handle starts by disconnecting it.
        // It can connect to another handle when released.
        removeConnectionForHandle(ref);

        if (dragging) {
            dragging.sourceHandle = ref;
        }
    }

    function addHandleConnection(refA, refB) {
        if (!refA || !refB) return;

        // A handle cannot connect to itself.
        if (
            refA.shapeId === refB.shapeId &&
            refA.handle === refB.handle
        ) {
            return;
        }

        // One-to-one rule:
        // Remove any previous connection belonging to either handle.
        removeConnectionForHandle(refA);
        removeConnectionForHandle(refB);

        connections.push({
            a: { ...refA },
            b: { ...refB }
        });

        refreshConnectionHandles();
    }

    function refreshConnectionHandles() {
        // Keep actual SVG handles available for connected shapes,
        // even when those shapes are no longer selected.
        shapes.forEach(shape => {
            if (!isShapeConnected(shape)) {
                if (shape !== selectedShape) {
                    shape.handles?.forEach(handle => handle.remove());
                    shape.handles = [];
                }

                return;
            }

            if (!shape.hidden && !shape.locked && !shape.handles?.length) {
                createHandlesForShape(shape);
            }
        });

        // Restore each visible handle's original colour first.
        shapes.forEach(shape => {
            shape.handles?.forEach(handle => {
                if (
                    handle.tagName?.toLowerCase() === "circle" &&
                    handle.hasAttribute("stroke") &&
                    handle.dataset.originalFill !== undefined
                ) {
                    handle.setAttribute("fill", handle.dataset.originalFill);
                }
            });
        });

        // Then colour both ends of every connection red.
        connections.forEach(connection => {
            const pairs = [connection.a, connection.b];

            pairs.forEach(ref => {
                const shape = shapes.find(item => item.id === ref.shapeId);
                if (!shape || shape.hidden || shape.locked) return;

                const visibleHandle = findVisibleSnapHandle({
                    shape,
                    end: ref.handle
                });

                if (!visibleHandle) return;

                if (visibleHandle.dataset.originalFill === undefined) {
                    visibleHandle.dataset.originalFill =
                        visibleHandle.getAttribute("fill") || "#10131a";
                }

                visibleHandle.setAttribute("fill", "#EF4444");
            });
        });

        bringHandlesToFront();
    }
    function findVisibleSnapHandle(target) {
        const { shape, end } = target;

        return shape.handles?.find(handle => {
            if (
                handle.tagName?.toLowerCase() !== "circle" ||
                !handle.hasAttribute("stroke")
            ) {
                return false;
            }

            if (
                handle.dataset.end === end ||
                handle.dataset.action === end
            ) {
                return true;
            }

            if (end.startsWith("v_")) {
                return handle.dataset.vertexIndex === end.slice(2) &&
                    handle.dataset.holeIndex === "-1";
            }

            if (end.startsWith("h_")) {
                const [, holeIndex, vertexIndex] = end.split("_");

                return handle.dataset.vertexIndex === vertexIndex &&
                    handle.dataset.holeIndex === holeIndex;
            }

            if (end.startsWith("svg_")) {
                return handle.dataset.anchorId === end.slice(4);
            }

            return false;
        });
    }

    function showSnapTarget(target) {
        if (
            activeSnapTargetVisual?.shape === target.shape &&
            activeSnapTargetVisual?.end === target.end
        ) {
            return;
        }

        hideSnapTarget();

        const visibleHandle = findVisibleSnapHandle(target);

        if (visibleHandle) {
            const originalFill = visibleHandle.getAttribute("fill");

            visibleHandle.setAttribute("fill", "#EF4444");

            activeSnapTargetVisual = {
                shape: target.shape,
                end: target.end,
                element: visibleHandle,
                originalFill,
                isTemporary: false
            };

            return;
        }

        // Render the target's actual handle when its shape is unselected.
        const handle = document.createElementNS(SVG_NS, "circle");

        let radius = 0.32;

        if (target.shape.type === "path") {
            radius = 0.26;
        }

        if (
            target.shape.type === "path" &&
            target.end.startsWith("svg_")
        ) {
            radius = 0.28;
        }

        if (
            target.shape.type === "curve" &&
            target.end === "radius"
        ) {
            radius = 0.36;
        }

        handle.setAttribute("cx", target.x);
        handle.setAttribute("cy", target.y);
        handle.setAttribute("r", radius);
        handle.setAttribute("fill", "#EF4444");
        handle.setAttribute("stroke", "#FFFFFF");
        handle.setAttribute("stroke-width", "0.1");
        handle.setAttribute("pointer-events", "none");

        workspace.appendChild(handle);

        activeSnapTargetVisual = {
            shape: target.shape,
            end: target.end,
            element: handle,
            isTemporary: true
        };
    }

    function hideSnapTarget() {
        if (!activeSnapTargetVisual) return;

        const visual = activeSnapTargetVisual;

        if (visual.isTemporary) {
            visual.element.remove();
        } else {
            visual.element.setAttribute(
                "fill",
                visual.originalFill
            );
        }

        activeSnapTargetVisual = null;
    }

    // Snap the normal blue geometry handles. Rotation controls and the
    // curve's green radius helper are intentionally excluded.
    function isSnapEndpoint(end, shapeType) {
        if (
            end === "rotate-a" ||
            end === "rotate-b" ||
            end === "corner-radius" ||
            (shapeType === "curve" && end === "radius")
        ) {
            return false;
        }

        return end === "start" ||
            end === "end" ||
            end === "radius" ||
            end === "rx" ||
            end === "ry" ||
            end === "nw" ||
            end === "n" ||
            end === "ne" ||
            end === "e" ||
            end === "se" ||
            end === "s" ||
            end === "sw" ||
            end === "w" ||
            end.startsWith("v_") ||
            end.startsWith("h_") ||
            end.startsWith("svg_");
    }

    function getSnapEndpoints(shape) {
        return getShapeEndpoints(shape).filter(point =>
            isSnapEndpoint(point.end, shape.type)
        );
    }

    function getSnapDistance() {
        const matrix = workspace.getScreenCTM();
        const scale = matrix
            ? Math.max(0.0001, Math.hypot(matrix.a, matrix.b))
            : 1;
        return 8 / scale;
    }

    function getSnappedPoint(x, y, currentShape, shiftKey = false) {
        // A dragged control only snaps if it is an actual endpoint handle.
        if (
            !snapEnabled ||
            shiftKey ||
            !isSnapEndpoint(
                dragging?.sourceHandle?.handle || "",
                dragging?.shape?.type
            )
        ) {
            dragging && (dragging.snappedTo = null);
            hideSnapTarget();
            if (endpointSnapIndicator) endpointSnapIndicator.style.display = "none";
            return { x, y };
        }

        let closest = null;
        let closestDist = getSnapDistance();

        for (const shape of shapes) {
            if (shape === currentShape || shape.hidden || shape.locked) continue;

            for (const point of getSnapEndpoints(shape)) {
                const distance = Math.hypot(x - point.x, y - point.y);
                if (distance <= closestDist) {
                    closest = point;
                    closestDist = distance;
                }
            }
        }

        if (!closest) {
            dragging.snappedTo = null;
            hideSnapTarget();
            if (endpointSnapIndicator) endpointSnapIndicator.style.display = "none";
            return { x, y };
        }

        dragging.snappedTo = { shape: closest.shape, end: closest.end };
        showSnapTarget(closest);

        if (endpointSnapIndicator) {
            endpointSnapIndicator.setAttribute("cx", closest.x);
            endpointSnapIndicator.setAttribute("cy", closest.y);
            endpointSnapIndicator.style.display = "block";
        }

        return { x: closest.x, y: closest.y };
    }

    function getAlignmentBounds(shape) {
        if (shape.type === "circle") {
            return { left: shape.cx - shape.radius, right: shape.cx + shape.radius, top: shape.cy - shape.radius, bottom: shape.cy + shape.radius };
        }
        if (shape.type === "ellipse") {
            return {
                left: shape.cx - shape.rx,
                right: shape.cx + shape.rx,
                top: shape.cy - shape.ry,
                bottom: shape.cy + shape.ry
            };
        }
        if (shape.type === "ellipse-arc") {
            return {
                left: shape.cx - shape.rx,
                right: shape.cx + shape.rx,
                top: shape.cy - shape.ry,
                bottom: shape.cy + shape.ry
            };
        }
        if (shape.type === "rectangle") {
            return { left: shape.x, right: shape.x + shape.width, top: shape.y, bottom: shape.y + shape.height };
        }
        if (shape.type === "line") {
            return { left: Math.min(shape.x1, shape.x2), right: Math.max(shape.x1, shape.x2), top: Math.min(shape.y1, shape.y2), bottom: Math.max(shape.y1, shape.y2) };
        }
        if (shape.type === "curve") {
            const { cx, cy, radius, startAngle, endAngle } = shape;

            let delta = endAngle - startAngle;

            while (delta < 0) delta += Math.PI * 2;
            while (delta >= Math.PI * 2) delta -= Math.PI * 2;

            const angles = [startAngle, endAngle];

            // Check whether an angle lies along the visible arc.
            const isOnArc = angle => {
                let difference = angle - startAngle;

                while (difference < 0) difference += Math.PI * 2;
                while (difference >= Math.PI * 2) difference -= Math.PI * 2;

                return difference <= delta;
            };

            // Include the four possible extreme points.
            [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach(angle => {
                if (isOnArc(angle)) {
                    angles.push(angle);
                }
            });

            const points = angles.map(angle => ({
                x: cx + radius * Math.cos(angle),
                y: cy + radius * Math.sin(angle)
            }));

            const xs = points.map(point => point.x);
            const ys = points.map(point => point.y);

            return {
                left: Math.min(...xs),
                right: Math.max(...xs),
                top: Math.min(...ys),
                bottom: Math.max(...ys)
            };
        }
        if (shape.type === "path") {

            // Imported SVG paths, including Bézier curves.
            if (
                typeof shape.svgPathData === "string" &&
                shape.element?.getBBox
            ) {
                try {
                    const bounds = shape.element.getBBox();

                    const offsetX = shape.offsetX || 0;
                    const offsetY = shape.offsetY || 0;

                    return {
                        left: bounds.x + offsetX,
                        right: bounds.x + bounds.width + offsetX,
                        top: bounds.y + offsetY,
                        bottom: bounds.y + bounds.height + offsetY
                    };
                } catch (error) {
                    // Fall through to regular path bounds.
                }
            }

            // Regular paths.
            if (shape.points?.length) {
                const xs = shape.points.map(p => p.x);
                const ys = shape.points.map(p => p.y);

                return {
                    left: Math.min(...xs),
                    right: Math.max(...xs),
                    top: Math.min(...ys),
                    bottom: Math.max(...ys)
                };
            }
        }
        return null;
    }

    function hideAlignmentGuides() {
        alignmentVertical.style.display = "none";
        alignmentHorizontal.style.display = "none";
    }

    function updateAlignmentGuides(movingShape) {
        hideAlignmentGuides();
        const movingBounds = getAlignmentBounds(movingShape);
        if (!movingBounds) return;

        const movingX = [movingBounds.left, (movingBounds.left + movingBounds.right) / 2, movingBounds.right];
        const movingY = [movingBounds.top, (movingBounds.top + movingBounds.bottom) / 2, movingBounds.bottom];

        const targetsX = [0, artboardSize / 2, artboardSize];
        const targetsY = [0, artboardSize / 2, artboardSize];

        shapes.forEach(other => {
            if (other === movingShape || other.hidden) return;
            const b = getAlignmentBounds(other);
            if (!b) return;
            targetsX.push(b.left, (b.left + b.right) / 2, b.right);
            targetsY.push(b.top, (b.top + b.bottom) / 2, b.bottom);
        });

        const tolerance = 0.12;
        const verticalMatch = movingX.find(v => targetsX.some(t => Math.abs(v - t) <= tolerance));
        const horizontalMatch = movingY.find(v => targetsY.some(t => Math.abs(v - t) <= tolerance));

        if (verticalMatch !== undefined) {
            alignmentVertical.setAttribute("x1", verticalMatch);
            alignmentVertical.setAttribute("x2", verticalMatch);
            alignmentVertical.setAttribute("y1", 0);
            alignmentVertical.setAttribute("y2", artboardSize);
            alignmentVertical.style.display = "block";
        }

        if (horizontalMatch !== undefined) {
            alignmentHorizontal.setAttribute("x1", 0);
            alignmentHorizontal.setAttribute("x2", artboardSize);
            alignmentHorizontal.setAttribute("y1", horizontalMatch);
            alignmentHorizontal.setAttribute("y2", horizontalMatch);
            alignmentHorizontal.style.display = "block";
        }
    }

    function getCustomAxisGroupMembers(groupId) {
        return customMirrorAxes.filter(axis => (axis.groupId || axis.id) === groupId);
    }
    function selectCustomAxis(axis) {
        selectedCustomAxisGroupId = axis.groupId || axis.id;
        selectedShape = null;
        selectedShapes = [];
        shapes.forEach(shape => shape.element?.classList.remove("is-selected"));
        renderCustomMirrorAxes();
    }
    function snapCustomAxisAngle(angle) {
        const quarterTurn = Math.PI / 2;
        const nearest = Math.round(angle / quarterTurn) * quarterTurn;
        const difference = Math.atan2(Math.sin(angle - nearest), Math.cos(angle - nearest));
        const snapRange = 5 * Math.PI / 180;
        return Math.abs(difference) <= snapRange ? nearest : angle;
    }
    function updateUniformAxisGroup(groupId, center, angle, halfLength) {
        const members = getCustomAxisGroupMembers(groupId), count = members.length;
        members.forEach((axis, index) => {
            const a = angle + index * Math.PI / count;
            const dx = Math.cos(a) * halfLength, dy = Math.sin(a) * halfLength;
            axis.x1 = center.x - dx; axis.y1 = center.y - dy;
            axis.x2 = center.x + dx; axis.y2 = center.y + dy;
        });
    }
    function copyCustomAxisGroup() {
        if (!selectedCustomAxisGroupId) return false;
        copiedCustomAxes = getCustomAxisGroupMembers(selectedCustomAxisGroupId).map(axis => structuredClone(axis));
        if (!copiedCustomAxes.length) return false;
        showToast(`Copied ${copiedCustomAxes.length} custom axis(es)`, "info");
        return true;
    }
    function pasteCustomAxisGroup() {
        if (!copiedCustomAxes.length) return false;
        beginHistoryAction();
        const groupId = `axis-group-${crypto.randomUUID()}`;
        customMirrorAxes.push(...copiedCustomAxes.map(axis => ({
            ...structuredClone(axis), id: `axis-${crypto.randomUUID()}`, groupId,
            x1: axis.x1 + COPY_OFFSET, y1: axis.y1 + COPY_OFFSET,
            x2: axis.x2 + COPY_OFFSET, y2: axis.y2 + COPY_OFFSET
        })));
        selectedCustomAxisGroupId = groupId;
        renderCustomMirrorAxes();
        commitHistoryAction();
        showToast("Pasted custom axis group", "success");
        return true;
    }
    function duplicateCustomAxisGroup() {
        if (!copyCustomAxisGroup()) return;
        pasteCustomAxisGroup();
    }
    function deleteSelectedCustomAxisGroup() {
        if (!selectedCustomAxisGroupId) return false;
        const previousLength = customMirrorAxes.length;
        beginHistoryAction();
        customMirrorAxes = customMirrorAxes.filter(axis => (axis.groupId || axis.id) !== selectedCustomAxisGroupId);
        selectedCustomAxisGroupId = null;
        renderCustomMirrorAxes();
        commitHistoryAction();
        if (customMirrorAxes.length !== previousLength) showToast("Deleted custom axis", "success");
        return customMirrorAxes.length !== previousLength;
    }
    function translateCustomAxisGroup(groupId, dx, dy, originals) {
        customMirrorAxes = customMirrorAxes.map(axis => {
            if ((axis.groupId || axis.id) !== groupId) return axis;
            const original = originals.find(item => item.id === axis.id);
            return { ...axis, x1: original.x1 + dx, y1: original.y1 + dy,
                x2: original.x2 + dx, y2: original.y2 + dy };
        });
    }
    function renderCustomMirrorAxes() {
        if (!customMirrorAxesGroup) return;
        customMirrorAxesGroup.innerHTML = "";
        customMirrorAxes.forEach(axis => {
            const line = document.createElementNS(SVG_NS, "line");
            line.setAttribute("x1", axis.x1); line.setAttribute("y1", axis.y1);
            line.setAttribute("x2", axis.x2); line.setAttribute("y2", axis.y2);
            line.setAttribute("stroke", (axis.groupId || axis.id) === selectedCustomAxisGroupId ? "#F97316" : "#EC4899");
            line.setAttribute("stroke-width", (axis.groupId || axis.id) === selectedCustomAxisGroupId ? "0.48" : "0.35");
            line.setAttribute("stroke-dasharray", "0.8 0.5");
            line.setAttribute("opacity", "0.95");
            line.setAttribute("pointer-events", "stroke");
            line.classList.add("custom-axis-line");
            line.dataset.axisId = axis.id;
            customMirrorAxesGroup.appendChild(line);
        });
        if (!selectedCustomAxisGroupId) return;
        const members = getCustomAxisGroupMembers(selectedCustomAxisGroupId);
        const handleAxes = members.some(axis => axis.uniform) ? members.slice(0, 1) : members;
        handleAxes.forEach(axis => {
            const addHandle = (x, y, action) => {
                const hit = document.createElementNS(SVG_NS, "circle");
                hit.setAttribute("cx", x); hit.setAttribute("cy", y);
                hit.setAttribute("r", "0.95"); hit.setAttribute("fill", "transparent");
                hit.setAttribute("pointer-events", "all");
                hit.classList.add("custom-axis-handle");
                hit.dataset.axisId = axis.id; hit.dataset.axisAction = action;
                customMirrorAxesGroup.appendChild(hit);
                const visible = document.createElementNS(SVG_NS, "circle");
                visible.setAttribute("cx", x); visible.setAttribute("cy", y);
                visible.setAttribute("r", "0.32");
                visible.setAttribute("fill", action === "center" ? "#10B981" : "#F97316");
                visible.setAttribute("pointer-events", "none");
                customMirrorAxesGroup.appendChild(visible);
            };
            addHandle(axis.x1, axis.y1, "start");
            addHandle(axis.x2, axis.y2, "end");
            addHandle((axis.x1 + axis.x2) / 2, (axis.y1 + axis.y2) / 2, "center");
        });
    }

    // ========================================================================
    // 13. WORKSPACE MOUSE/POINTER DRAG & CANVAS INTERACTIONS
    // ========================================================================
    workspace.addEventListener("pointerdown", event => {
        // Close context menu on any click
        hideContextMenu();

        const pos = getSVGPosition(event);

        // Two-point free axis or a uniform fan arrangement.
        if (isPlacingMirrorAxis) {
            if (event.button !== 0) return;
            const point = { x: Math.round(pos.x * 2) / 2, y: Math.round(pos.y * 2) / 2 };
            if (!mirrorAxisPlacementPoints.length) {
                beginHistoryAction();
                mirrorAxisPlacementPoints.push(point);
                showToast(mirrorAxisModeSelect?.value === "uniform"
                    ? "Click the centre, then set the direction and visible length."
                    : "First endpoint placed. Click the second endpoint.", "info");
            } else {
                const start = mirrorAxisPlacementPoints[0];
                const dx = point.x - start.x, dy = point.y - start.y;
                const halfLength = Math.hypot(dx, dy);
                if (halfLength < 0.25) {
                    showToast("Choose a point farther from the first point.", "warning");
                    return;
                }
                const groupId = `axis-group-${crypto.randomUUID()}`;
                if (mirrorAxisModeSelect?.value === "uniform") {
                    const count = Math.max(2, Math.min(24, Math.round(Number(mirrorAxisCountInput?.value) || 3)));
                    const baseAngle = Math.atan2(dy, dx);
                    for (let index = 0; index < count; index++) {
                        const angle = baseAngle + index * Math.PI / count;
                        const vx = Math.cos(angle) * halfLength, vy = Math.sin(angle) * halfLength;
                        customMirrorAxes.push({ id: `axis-${crypto.randomUUID()}`, groupId, uniform: true,
                            x1: start.x - vx, y1: start.y - vy, x2: start.x + vx, y2: start.y + vy, active: true });
                    }
                    showToast(`Created ${count} equally spaced axes (${(180 / count).toFixed(2)}° apart)`, "success");
                } else {
                    customMirrorAxes.push({ id: `axis-${crypto.randomUUID()}`, groupId, uniform: false,
                        x1: start.x, y1: start.y, x2: point.x, y2: point.y, active: true });
                    showToast("Custom mirror axis set!", "success");
                }
                selectedCustomAxisGroupId = groupId;
                mirrorAxisPlacementPoints = [];
                isPlacingMirrorAxis = false;
                customMirrorToolBtn?.classList.remove("active");
                renderCustomMirrorAxes();
                commitHistoryAction();
            }
            return;
        }
        const axisHandle = event.target.closest?.(".custom-axis-handle");
        const axisLine = event.target.closest?.(".custom-axis-line");
        if (axisHandle || axisLine) {
            const target = axisHandle || axisLine;
            const axis = customMirrorAxes.find(item => item.id === target.dataset.axisId);
            if (!axis) return;
            selectCustomAxis(axis);
            if (axisHandle) {
                beginHistoryAction();
                workspace.setPointerCapture?.(event.pointerId);
                customAxisDrag = { groupId: axis.groupId || axis.id, axisId: axis.id,
                    action: axisHandle.dataset.axisAction, start: pos,
                    original: structuredClone(getCustomAxisGroupMembers(axis.groupId || axis.id)) };
                event.preventDefault();
            }
            return;
        }

        // Path drawing in progress
        if (pathDrawing) {
            if (event.button !== 0) return;
            event.preventDefault();
            pathDrawing.points.push(pos);
            const pathData = createPathData(pathDrawing.points, pathDrawing.curved);
            pathDrawing.preview.setAttribute("d", pathData);
            return;
        }

        beginHistoryAction();
        if (event.button === 0 && event.target.setPointerCapture) {
            event.target.setPointerCapture(event.pointerId);
        }

        // Check if locked shape clicked
        const lockedShape = shapes.find(shape => {
            const elements = [shape.element, shape.hoverBg, shape.guideBg, shape.guide, shape.hitLine, shape.hitPath, ...(shape.handles || [])];
            return elements.includes(event.target);
        });

        if (lockedShape?.locked) {
            selectShape(lockedShape, event.shiftKey);
            return;
        }

        const curveHit = event.target.closest(".curve-hit-area");
        const ellipseArcHit = event.target.closest(".ellipse-arc-handle-hit");
        const hitArea = event.target.closest(".edit-hit-area");
        const basicHit = event.target.closest(".basic-hit-area");
        const vertexHit = event.target.closest(".path-vertex-hit-area");
        const svgAnchorHit = event.target.closest(".svg-anchor-hit-area");
        const svgControlHit = event.target.closest(".svg-control-hit-area");




        // Imported SVG control-point dragging
        if (svgControlHit) {
            const shape = shapes.find(s =>
                s.type === "path" && s.handles?.includes(svgControlHit)
            );

            if (!shape) return;

            selectShape(shape);

            const segment = shape.svgEditableSegments.find(
                item => item.id === svgControlHit.dataset.segmentId
            );

            if (!segment) return;

            dragging = {
                shape,
                type: "svg-control",
                segmentId: segment.id,
                controlX: svgControlHit.dataset.controlX,
                controlY: svgControlHit.dataset.controlY,
                startX: pos.x,
                startY: pos.y,
                originalSegments: cloneSVGSegments(shape.svgEditableSegments)
            };

            return;
        }

        // Imported SVG anchor dragging with endpoint snapping
        if (svgAnchorHit) {
            const shape = shapes.find(s =>
                s.type === "path" && s.handles?.includes(svgAnchorHit)
            );

            if (!shape) return;

            const anchorId = svgAnchorHit.dataset.anchorId;

            const anchor = shape.svgAnchors?.find(
                item => item.id === anchorId
            );

            if (!anchor) return;

            selectShape(shape);

            dragging = {
                shape,
                type: "svg-anchor",
                anchorId,

                startX: pos.x,
                startY: pos.y,

                // Use the visible canvas position, including any SVG offset,
                // so snapping compares the same coordinates as line endpoints.
                anchorStartX: anchor.x + (shape.offsetX || 0),
                anchorStartY: anchor.y + (shape.offsetY || 0),

                originalSegments: cloneSVGSegments(
                    shape.svgEditableSegments
                )
            };

            // Register this endpoint with the snapping system.
            prepareHandleDrag(shape, `svg_${anchorId}`);

            return;
        }


        // 1. Path Vertex Handle Drag
        if (vertexHit) {
            const shape = shapes.find(s => s.type === "path" && s.handles?.includes(vertexHit));
            if (!shape) return;
            selectShape(shape);

            const vIdx = Number(vertexHit.dataset.vertexIndex);
            const hIdx = Number(vertexHit.dataset.holeIndex);

            dragging = {
                shape,
                type: "path-vertex",
                vertexIndex: vIdx,
                holeIndex: hIdx
            };

            prepareHandleDrag(
                shape,
                hIdx === -1
                    ? `v_${vIdx}`
                    : `h_${hIdx}_${vIdx}`
            );
            return;
        }

        // 2. Circle / Rectangle Resize Handle
        if (basicHit) {
            const shape = shapes.find(s =>
                (s.type === "circle" ||
                    s.type === "ellipse" ||
                    s.type === "rectangle") &&
                s.handles?.includes(basicHit)
            );
            if (!shape) return;
            selectShape(shape);

            const basicAction = basicHit.dataset.action;
            const basicHandleStart = getShapeEndpoints(shape).find(
                point => point.end === basicAction
            );

            dragging = {
                shape,
                type: "basic-handle",
                action: basicAction,
                startX: pos.x,
                startY: pos.y,
                handleStartX: basicHandleStart?.x ?? pos.x,
                handleStartY: basicHandleStart?.y ?? pos.y,
                initialX: shape.x,
                initialY: shape.y,
                initialWidth: shape.width,
                initialHeight: shape.height,
                initialRadius: shape.radius,
                initialCornerRadius: shape.cornerRadius || 0
            };
            prepareHandleDrag(shape, basicHit.dataset.action);
            // Show helper guides
            shape.horizontalGuide.style.display = "block";
            shape.verticalGuide.style.display = "block";
            return;
        }

        // 3. Curve Handle
        if (curveHit) {
            const shape = shapes.find(s =>
                s.type === "curve" &&
                s.handles?.includes(curveHit)
            );

            if (!shape) return;

            const action = curveHit.dataset.action;

            if (selectedShape !== shape) {
                selectShape(shape);
            }

            // Determine fixed pivot for yellow rotation handles
            let pivot = null;

            if (action === "rotate-a") {
                pivot = {
                    x: shape.cx + shape.radius * Math.cos(shape.startAngle),
                    y: shape.cy + shape.radius * Math.sin(shape.startAngle)
                };
            }

            else if (action === "rotate-b") {
                pivot = {
                    x: shape.cx + shape.radius * Math.cos(shape.endAngle),
                    y: shape.cy + shape.radius * Math.sin(shape.endAngle)
                };
            }

            const initialCursorAngle = pivot
                ? Math.atan2(
                    pos.y - pivot.y,
                    pos.x - pivot.x
                )
                : null;

            dragging = {
                shape,
                type: "curve-handle",
                action,

                startX: pos.x,
                startY: pos.y,

                startRadius: shape.radius,

                startCx: shape.cx,
                startCy: shape.cy,

                startAngle: shape.startAngle,
                initialEndAngle: shape.endAngle,

                pivot,
                initialCursorAngle,

                snappedTo: null
            };
            prepareHandleDrag(shape, action);
            // Show all curve helper guides
            shape.circumferenceGuide.style.display = "block";
            shape.horizontalGuide.style.display = "block";
            shape.verticalGuide.style.display = "block";
            shape.startRadialGuide.style.display = "block";
            shape.endRadialGuide.style.display = "block";
            shape.angleGuide.style.display = "block";

            return;
        }

        // Ellipse Arc Handle
        if (ellipseArcHit) {
            const shape = shapes.find(s =>
                s.type === "ellipse-arc" &&
                s.handles?.includes(ellipseArcHit)
            );

            if (!shape) return;

            const action = ellipseArcHit.dataset.action;

            selectShape(shape);

            dragging = {
                shape,
                type: "ellipse-arc-handle",
                action,
                snappedTo: null
            };

            prepareHandleDrag(shape, action);

            return;
        }
        // 4. Line Endpoint Handle
        if (hitArea) {
            const shape = shapes.find(s => s.type === "line" && s.handles?.includes(hitArea));
            if (!shape) return;
            selectShape(shape);

            dragging = {
                shape,
                type: "endpoint",
                end: hitArea.dataset.end,
                snappedTo: null
            };
            prepareHandleDrag(shape, hitArea.dataset.end);
            return;
        }

        // 5. Shape Body Selection & Move
        // The visible path can contain nested SVG elements, so accept a
        // pointer event on the body itself or on one of its child elements.
        const isBodyTarget = element =>
            !!element && (
                element === event.target ||
                (typeof element.contains === "function" && element.contains(event.target))
            );

        const clickedShape = shapes.find(item => {
            if (item.hidden || item.locked) return false;
            if (
                item.type === "circle" ||
                item.type === "ellipse" ||
                item.type === "rectangle" ||
                item.type === "path"
            ) {
                return isBodyTarget(item.element) || isBodyTarget(item.strokeElement);
            }
            if (item.type === "line") {
                return isBodyTarget(item.hitLine) || isBodyTarget(item.element);
            }
            if (item.type === "curve" || item.type === "ellipse-arc") {
                return isBodyTarget(item.hitPath) || isBodyTarget(item.element);
            }
            return false;
        });

        if (clickedShape) {

            // Preserve the existing multi-selection when dragging
            // a shape that is already selected.
            if (
                !selectedShapes.includes(clickedShape) ||
                event.shiftKey
            ) {
                selectShape(clickedShape, event.shiftKey);
            }

            dragging = {
                shape: clickedShape,
                type: "body",
                previousX: pos.x,
                previousY: pos.y,
                snappedTo: null
            };
            if (clickedShape.type === "curve") {
                clickedShape.horizontalGuide.style.display = "block";
                clickedShape.angleGuide.style.display = "block";
            }
            return;
        }

        // 6. Clicking empty canvas -> start marquee selection box
        if (event.button === 0) {
            marqueeStart = {
                x: pos.x,
                y: pos.y,
                shiftKey: event.shiftKey,
                initialSelection: event.shiftKey ? [...selectedShapes] : []
            };
            if (!event.shiftKey) {
                selectShape(null);
            }
            if (marqueeSelectionBox) {
                marqueeSelectionBox.setAttribute("x", pos.x);
                marqueeSelectionBox.setAttribute("y", pos.y);
                marqueeSelectionBox.setAttribute("width", "0");
                marqueeSelectionBox.setAttribute("height", "0");
                marqueeSelectionBox.style.display = "block";
            }
        }
    });

    workspace.addEventListener("pointermove", event => {
        const position = getSVGPosition(event);
        if (customAxisDrag) {
            const dx = position.x - customAxisDrag.start.x, dy = position.y - customAxisDrag.start.y;
            const primary = customAxisDrag.original.find(axis => axis.id === customAxisDrag.axisId) || customAxisDrag.original[0];
            if (primary) {
                if (primary.uniform && customAxisDrag.action !== "center") {
                    const center = { x: (primary.x1 + primary.x2) / 2, y: (primary.y1 + primary.y2) / 2 };
                    const target = customAxisDrag.action === "start"
                        ? { x: primary.x1 + dx, y: primary.y1 + dy }
                        : { x: primary.x2 + dx, y: primary.y2 + dy };
                    const targetAngle = snapCustomAxisAngle(Math.atan2(target.y - center.y, target.x - center.x));
                    updateUniformAxisGroup(customAxisDrag.groupId, center, targetAngle,
                        Math.max(0.25, Math.hypot(target.x - center.x, target.y - center.y)));
                } else if (customAxisDrag.action === "center") {
                    const originalCenter = { x: (primary.x1 + primary.x2) / 2, y: (primary.y1 + primary.y2) / 2 };
                    const snappedCenter = { x: Math.round(originalCenter.x + dx), y: Math.round(originalCenter.y + dy) };
                    translateCustomAxisGroup(customAxisDrag.groupId,
                        snappedCenter.x - originalCenter.x, snappedCenter.y - originalCenter.y,
                        customAxisDrag.original);
                } else {
                    const axis = customMirrorAxes.find(item => item.id === customAxisDrag.axisId);
                    if (axis && customAxisDrag.action === "start") {
                        const fixed = { x: primary.x2, y: primary.y2 };
                        const moving = { x: primary.x1 + dx, y: primary.y1 + dy };
                        const length = Math.hypot(moving.x - fixed.x, moving.y - fixed.y);
                        const angle = snapCustomAxisAngle(Math.atan2(moving.y - fixed.y, moving.x - fixed.x));
                        axis.x1 = fixed.x + Math.cos(angle) * length;
                        axis.y1 = fixed.y + Math.sin(angle) * length;
                    } else if (axis) {
                        const fixed = { x: primary.x1, y: primary.y1 };
                        const moving = { x: primary.x2 + dx, y: primary.y2 + dy };
                        const length = Math.hypot(moving.x - fixed.x, moving.y - fixed.y);
                        const angle = snapCustomAxisAngle(Math.atan2(moving.y - fixed.y, moving.x - fixed.x));
                        axis.x2 = fixed.x + Math.cos(angle) * length;
                        axis.y2 = fixed.y + Math.sin(angle) * length;
                    }
                }
                renderCustomMirrorAxes();
            }
            return;
        }

        // Grid Hover Highlight
        if (gridHighlightToggle?.checked && gridHoverMarker) {
            const rx = Math.round(position.x);
            const ry = Math.round(position.y);
            gridHoverMarker.setAttribute("cx", rx);
            gridHoverMarker.setAttribute("cy", ry);
            gridHoverMarker.style.display = "block";
        }

        // Marquee Selection Box Update
        if (marqueeStart && marqueeSelectionBox) {
            const minX = Math.min(marqueeStart.x, position.x);
            const minY = Math.min(marqueeStart.y, position.y);
            const width = Math.abs(position.x - marqueeStart.x);
            const height = Math.abs(position.y - marqueeStart.y);

            marqueeSelectionBox.setAttribute("x", minX);
            marqueeSelectionBox.setAttribute("y", minY);
            marqueeSelectionBox.setAttribute("width", width);
            marqueeSelectionBox.setAttribute("height", height);

            const marqueeRect = { left: minX, right: minX + width, top: minY, bottom: minY + height };
            const intersected = [];

            shapes.forEach(shape => {
                if (shape.hidden || shape.locked) return;
                const b = getAlignmentBounds(shape);
                if (b && !(b.right < marqueeRect.left || b.left > marqueeRect.right || b.bottom < marqueeRect.top || b.top > marqueeRect.bottom)) {
                    intersected.push(shape);
                }
            });

            if (marqueeStart.shiftKey) {
                const combined = Array.from(new Set([...marqueeStart.initialSelection, ...intersected]));
                selectedShapes = combined;
                selectedShape = selectedShapes[0] || null;
            } else {
                selectedShapes = intersected;
                selectedShape = intersected[0] || null;
            }

            shapes.forEach(item => {
                if (item.element) {
                    item.element.classList.toggle("is-selected", selectedShapes.includes(item));
                }
            });
            updatePropertiesPanel();
            updateMeasurementPanel();
            renderLayers();
            return;
        }

        if (!dragging || dragging.shape.locked || dragging.shape.hidden) return;

        const shape = dragging.shape;


        // Move an SVG anchor with endpoint snapping.
        if (dragging.type === "svg-anchor") {

            const snapped = getSnappedPoint(
                dragging.anchorStartX +
                (position.x - dragging.startX),
                dragging.anchorStartY +
                (position.y - dragging.startY),
                shape,
                event.shiftKey
            );

            const dx = snapped.x - dragging.anchorStartX;
            const dy = snapped.y - dragging.anchorStartY;

            shape.svgEditableSegments = cloneSVGSegments(
                dragging.originalSegments
            );

            moveSVGAnchor(
                shape,
                dragging.anchorId,
                dx,
                dy
            );

            shape.svgAnchors = buildSVGAnchorMap(
                shape.svgEditableSegments
            );

            shape.svgPathData = serializeSVGSegments(
                shape.svgEditableSegments
            );

            updatePathShape(shape);
            return;
        }

        // Move an individual Bézier control point.
        if (dragging.type === "svg-control") {
            const dx = position.x - dragging.startX;
            const dy = position.y - dragging.startY;

            shape.svgEditableSegments = cloneSVGSegments(
                dragging.originalSegments
            );

            const segment = shape.svgEditableSegments.find(
                item => item.id === dragging.segmentId
            );

            if (!segment) return;

            segment[dragging.controlX] += dx;
            segment[dragging.controlY] += dy;

            shape.svgPathData = serializeSVGSegments(
                shape.svgEditableSegments
            );

            updatePathShape(shape);
            return;
        }



        // Path Vertex Move
        if (dragging.type === "path-vertex") {
            const targetPoint = dragging.holeIndex === -1
                ? shape.points[dragging.vertexIndex]
                : (Array.isArray(shape.holes[dragging.holeIndex])
                    ? shape.holes[dragging.holeIndex][dragging.vertexIndex]
                    : shape.holes[dragging.holeIndex].points[dragging.vertexIndex]);

            if (targetPoint) {
                const snapped = getSnappedPoint(
                    position.x,
                    position.y,
                    shape,
                    event.shiftKey
                );

                targetPoint.x = dragging.snappedTo
                    ? snapped.x
                    : Math.round(snapped.x * 10) / 10;
                targetPoint.y = dragging.snappedTo
                    ? snapped.y
                    : Math.round(snapped.y * 10) / 10;

                updatePathShape(shape);
            }
            return;
        }

        // Line Endpoint Drag (with snapping and Shift override)
        if (dragging.type === "endpoint") {
            const snapped = getSnappedPoint(position.x, position.y, shape, event.shiftKey);
            if (dragging.end === "start") {
                shape.x1 = snapped.x;
                shape.y1 = snapped.y;
            } else {
                shape.x2 = snapped.x;
                shape.y2 = snapped.y;
            }
            updateLine(shape);
            dragging.shape.alignedGuide.style.display = "block";
            dragging.shape.perpendicularGuide.style.display = "block";
            return;
        }

        // =====================================
        // CURVE CENTER DRAG
        // =====================================

        if (dragging.type === "curve-center") {

            const dx = position.x - dragging.startX;
            const dy = position.y - dragging.startY;

            const newX = dragging.initialCx + dx;
            const newY = dragging.initialCy + dy;

            // Snap center to 1-unit grid
            const snappedX = event.shiftKey ? newX : Math.round(newX);
            const snappedY = event.shiftKey ? newY : Math.round(newY);

            shape.cx = Math.max(
                shape.radius,
                Math.min(artboardSize - shape.radius, snappedX)
            );

            shape.cy = Math.max(
                shape.radius,
                Math.min(artboardSize - shape.radius, snappedY)
            );

            updateCurve(shape);
            return;
        }


        // =====================================
        // CURVE HANDLE MOVEMENT
        // =====================================

        if (dragging.type === "curve-handle") {

            const action = dragging.action;
            const snappedPosition = getSnappedPoint(
                position.x,
                position.y,
                shape,
                event.shiftKey
            );

            // BLUE A: Change start angle
            if (action === "start") {

                const endpointDX = snappedPosition.x - shape.cx;
                const endpointDY = snappedPosition.y - shape.cy;

                if (dragging.snappedTo) {
                    shape.radius = Math.max(
                        0.3,
                        Math.min(artboardSize, Math.hypot(endpointDX, endpointDY))
                    );
                }

                const angle = Math.atan2(endpointDY, endpointDX);

                shape.startAngle = dragging.snappedTo ? angle : snapAngle(angle);
            }


            // BLUE B: Change end angle
            else if (action === "end") {

                const endpointDX = snappedPosition.x - shape.cx;
                const endpointDY = snappedPosition.y - shape.cy;

                if (dragging.snappedTo) {
                    shape.radius = Math.max(
                        0.3,
                        Math.min(artboardSize, Math.hypot(endpointDX, endpointDY))
                    );
                }

                const angle = Math.atan2(endpointDY, endpointDX);

                shape.endAngle = dragging.snappedTo ? angle : snapAngle(angle);
            }


            // YELLOW: Rotate around fixed endpoint
            else if (
                action === "rotate-a" ||
                action === "rotate-b"
            ) {

                const currentAngle = Math.atan2(
                    snappedPosition.y - dragging.pivot.y,
                    snappedPosition.x - dragging.pivot.x
                );

                let rotation =
                    currentAngle - dragging.initialCursorAngle;

                // Normalize rotation
                rotation = Math.atan2(
                    Math.sin(rotation),
                    Math.cos(rotation)
                );

                // Snap rotation to 10 degrees
                rotation = snapAngle(rotation);

                const pivot = dragging.pivot;

                const dx = dragging.startCx - pivot.x;
                const dy = dragging.startCy - pivot.y;

                // Rotate curve centre around fixed endpoint
                shape.cx = pivot.x +
                    dx * Math.cos(rotation) -
                    dy * Math.sin(rotation);

                shape.cy = pivot.y +
                    dx * Math.sin(rotation) +
                    dy * Math.cos(rotation);

                // Rotate both endpoints by exactly the same amount
                shape.startAngle = dragging.startAngle + rotation;
                shape.endAngle = dragging.initialEndAngle + rotation;
            }


            // GREEN: Change radius vertically
            else if (action === "radius") {

                // Use the unsnapped pointer position and retain 0.2-unit precision.
                const movement = dragging.startY - position.y;
                const newRadius = dragging.startRadius + movement;
                const clampedRadius = Math.max(0.3, Math.min(artboardSize, newRadius));

                shape.radius = Math.round(clampedRadius / 0.2) * 0.2;
            }

            updateCurve(shape);
            return;
        }

        // Ellipse Arc Handle Movement
        if (dragging.type === "ellipse-arc-handle") {
            const action = dragging.action;

            const snappedPosition = getSnappedPoint(
                position.x,
                position.y,
                shape,
                event.shiftKey
            );

            const rotation = shape.rotation || 0;

            const dx = snappedPosition.x - shape.cx;
            const dy = snappedPosition.y - shape.cy;

            // Convert pointer position into ellipse-local coordinates
            const localX =
                dx * Math.cos(rotation) +
                dy * Math.sin(rotation);

            const localY =
                -dx * Math.sin(rotation) +
                dy * Math.cos(rotation);

            if (action === "start" || action === "end") {
                if (dragging.snappedTo) {
                    // Scale both ellipse radii equally so the endpoint can
                    // reach the target without changing the ellipse's aspect ratio.
                    const scale = Math.hypot(
                        localX / shape.rx,
                        localY / shape.ry
                    );

                    if (Number.isFinite(scale) && scale > 0) {
                        shape.rx = Math.max(0.2, shape.rx * scale);
                        shape.ry = Math.max(0.2, shape.ry * scale);
                    }
                }

                const angle = Math.atan2(
                    localY / shape.ry,
                    localX / shape.rx
                );

                if (action === "start") {
                    shape.startAngle = dragging.snappedTo ? angle : snapAngle(angle);
                } else {
                    shape.endAngle = dragging.snappedTo ? angle : snapAngle(angle);
                }

            } else if (action === "rx") {
                shape.rx = Math.max(0.2, Math.abs(localX));

            } else if (action === "ry") {
                shape.ry = Math.max(0.2, Math.abs(localY));
            }

            updateEllipseArc(shape);
            return;
        }
        // Basic Shape Handle Resize (Circle / Rect)
        if (dragging.type === "basic-handle") {
            const snappedPosition = getSnappedPoint(
                position.x,
                position.y,
                shape,
                event.shiftKey
            );
            if (shape.type === "circle") {
                const dist = Math.hypot(
                    snappedPosition.x - shape.cx,
                    snappedPosition.y - shape.cy
                );

                shape.radius = Math.max(0.2, Math.min(artboardSize, dist));
                updateBasicShape(shape);

            } else if (shape.type === "ellipse") {
                if (dragging.action === "rx") {
                    shape.rx = Math.max(
                        0.2,
                        Math.abs(snappedPosition.x - shape.cx)
                    );

                } else if (dragging.action === "ry") {
                    shape.ry = Math.max(
                        0.2,
                        Math.abs(snappedPosition.y - shape.cy)
                    );
                }

                updateBasicShape(shape);

                updateBasicShape(shape);
            } else if (shape.type === "rectangle") {
                const dx = snappedPosition.x - dragging.handleStartX;
                const dy = snappedPosition.y - dragging.handleStartY;
                const action = dragging.action;
                if (dragging.action === "corner-radius") {
                    const maxRadius = Math.min(shape.width, shape.height) / 2;
                    const rawRadius = Math.max(0, Math.min(maxRadius, position.x - shape.x));

                    // Use the unsnapped pointer and update in fine 0.2-unit increments.
                    shape.cornerRadius = Math.min(
                        maxRadius,
                        Math.round(rawRadius / 0.2) * 0.2
                    );

                    updateBasicShape(shape);
                    return;
                }

                if (action.includes("e")) shape.width = Math.max(0.5, dragging.initialWidth + dx);
                if (action.includes("s")) shape.height = Math.max(0.5, dragging.initialHeight + dy);
                if (action.includes("w")) {
                    const newW = Math.max(0.5, dragging.initialWidth - dx);
                    shape.x = dragging.initialX + (dragging.initialWidth - newW);
                    shape.width = newW;
                }
                if (action.includes("n")) {
                    const newH = Math.max(0.5, dragging.initialHeight - dy);
                    shape.y = dragging.initialY + (dragging.initialHeight - newH);
                    shape.height = newH;
                }
                updateBasicShape(shape);
            }
            return;
        }

        // Whole Shape Body Drag (Multi-selection group move, preserving artboardSize)
        if (dragging.type === "body") {

            let dx = position.x - dragging.previousX;
            let dy = position.y - dragging.previousY;

            dragging.previousX = position.x;
            dragging.previousY = position.y;


            // Move each symmetry group through only one representative.
            // syncSymmetryGroup() will update the other members.
            const selectedTargets = selectedShapes.length
                ? selectedShapes
                : [shape];

            const targets = [];
            const seenSymmetryGroups = new Set();

            selectedTargets.forEach(item => {
                if (item.symmetryGroupId) {
                    if (seenSymmetryGroups.has(item.symmetryGroupId)) {
                        return;
                    }

                    seenSymmetryGroups.add(item.symmetryGroupId);

                    // Prefer the shape actually being dragged.
                    const representative =
                        shape.symmetryGroupId === item.symmetryGroupId
                            ? shape
                            : item;

                    targets.push(representative);
                } else {
                    targets.push(item);
                }
            });

            const movingShapes = new Set(
                selectedTargets
            );


            let closestSource = null;
            let closestTarget = null;
            let closestDist = getSnapDistance();

            // Moving a shape body uses the exact same endpoint-to-endpoint
            // rule as dragging an endpoint handle.
            if (snapEnabled && !event.shiftKey) {
                for (const movingShape of targets) {
                    for (const source of getSnapEndpoints(movingShape)) {
                        for (const stationaryShape of shapes) {
                            if (
                                movingShapes.has(stationaryShape) ||
                                stationaryShape.hidden ||
                                stationaryShape.locked
                            ) continue;

                            for (const target of getSnapEndpoints(stationaryShape)) {
                                const distance = Math.hypot(
                                    source.x + dx - target.x,
                                    source.y + dy - target.y
                                );

                                if (distance <= closestDist) {
                                    closestDist = distance;
                                    closestSource = source;
                                    closestTarget = target;
                                }
                            }
                        }
                    }
                }
            }

            if (closestSource && closestTarget) {
                // Move the whole selection just enough to make the two
                // endpoint handles occupy exactly the same position.
                dx += closestTarget.x - (closestSource.x + dx);
                dy += closestTarget.y - (closestSource.y + dy);

                dragging.sourceHandle = {
                    shapeId: ensureShapeId(closestSource.shape),
                    handle: closestSource.end
                };
                dragging.snappedTo = {
                    shape: closestTarget.shape,
                    end: closestTarget.end
                };

                showSnapTarget(closestTarget);

                if (endpointSnapIndicator) {
                    endpointSnapIndicator.setAttribute("cx", closestTarget.x);
                    endpointSnapIndicator.setAttribute("cy", closestTarget.y);
                    endpointSnapIndicator.style.display = "block";
                }
            } else {
                dragging.sourceHandle = null;
                dragging.snappedTo = null;
                hideSnapTarget();

                if (endpointSnapIndicator) {
                    endpointSnapIndicator.style.display = "none";
                }
            }

            // Calculate one shared movement limit for the entire selection.
            // Per-shape clamping after snapping can move the source handle away
            // from its target, making the red handles appear connected when
            // their actual coordinates no longer match.
            let minAllowedDX = -Infinity;
            let maxAllowedDX = Infinity;
            let minAllowedDY = -Infinity;
            let maxAllowedDY = Infinity;

            targets.forEach(item => {
                if (item.type === "line") {
                    const minX = Math.min(item.x1, item.x2);
                    const maxX = Math.max(item.x1, item.x2);
                    const minY = Math.min(item.y1, item.y2);
                    const maxY = Math.max(item.y1, item.y2);

                    minAllowedDX = Math.max(minAllowedDX, -minX);
                    maxAllowedDX = Math.min(maxAllowedDX, artboardSize - maxX);
                    minAllowedDY = Math.max(minAllowedDY, -minY);
                    maxAllowedDY = Math.min(maxAllowedDY, artboardSize - maxY);
                } else if (item.type === "rectangle") {
                    minAllowedDX = Math.max(minAllowedDX, -item.x);
                    maxAllowedDX = Math.min(maxAllowedDX, artboardSize - item.width - item.x);
                    minAllowedDY = Math.max(minAllowedDY, -item.y);
                    maxAllowedDY = Math.min(maxAllowedDY, artboardSize - item.height - item.y);
                } else if (
                    item.type === "circle" ||
                    item.type === "ellipse" ||
                    item.type === "curve" ||
                    item.type === "ellipse-arc"
                ) {
                    minAllowedDX = Math.max(minAllowedDX, -item.cx);
                    maxAllowedDX = Math.min(maxAllowedDX, artboardSize - item.cx);
                    minAllowedDY = Math.max(minAllowedDY, -item.cy);
                    maxAllowedDY = Math.min(maxAllowedDY, artboardSize - item.cy);
                }
            });

            const originalDX = dx;
            const originalDY = dy;

            dx = Math.max(minAllowedDX, Math.min(maxAllowedDX, dx));
            dy = Math.max(minAllowedDY, Math.min(maxAllowedDY, dy));

            // If the artboard boundary prevents the requested snap movement,
            // cancel the pending connection instead of recording a false one.
            if (dx !== originalDX || dy !== originalDY) {
                dragging.sourceHandle = null;
                dragging.snappedTo = null;
                hideSnapTarget();
            }

            targets.forEach(item => {
                if (item.type === "line") {
                    item.x1 += dx;
                    item.y1 += dy;
                    item.x2 += dx;
                    item.y2 += dy;
                    updateLine(item);
                } else if (item.type === "curve") {
                    item.cx = Math.max(0, Math.min(artboardSize, item.cx + dx));
                    item.cy = Math.max(0, Math.min(artboardSize, item.cy + dy));
                    updateCurve(item);
                } else if (item.type === "ellipse-arc") {
                    item.cx = Math.max(0, Math.min(artboardSize, item.cx + dx));
                    item.cy = Math.max(0, Math.min(artboardSize, item.cy + dy));
                    updateEllipseArc(item);
                } else if (item.type === "circle") {
                    item.cx = Math.max(0, Math.min(artboardSize, item.cx + dx));
                    item.cy = Math.max(0, Math.min(artboardSize, item.cy + dy));
                    updateBasicShape(item);
                } else if (item.type === "ellipse") {
                    item.cx = Math.max(0, Math.min(artboardSize, item.cx + dx));
                    item.cy = Math.max(0, Math.min(artboardSize, item.cy + dy));
                    updateBasicShape(item);
                } else if (item.type === "rectangle") {
                    item.x = Math.max(0, Math.min(artboardSize - item.width, item.x + dx));
                    item.y = Math.max(0, Math.min(artboardSize - item.height, item.y + dy));
                    updateBasicShape(item);
                } else if (item.type === "path") {

                    if (typeof item.svgPathData === "string") {
                        item.offsetX = (item.offsetX || 0) + dx;
                        item.offsetY = (item.offsetY || 0) + dy;
                    } else {
                        item.points.forEach(p => {
                            p.x += dx;
                            p.y += dy;
                        });

                        (item.holes || []).forEach(h => {
                            const pts = Array.isArray(h) ? h : h.points;
                            pts.forEach(p => {
                                p.x += dx;
                                p.y += dy;
                            });
                        });
                    }

                    updatePathShape(item);
                }
            });

            updateAlignmentGuides(shape);
        }
    });

    function stopMovement(event) {
        if (customAxisDrag) {
            if (workspace.hasPointerCapture?.(event?.pointerId)) workspace.releasePointerCapture(event.pointerId);
            customAxisDrag = null;
            renderCustomMirrorAxes();
            commitHistoryAction();
            return;
        }
        if (event && event.target.hasPointerCapture?.(event.pointerId)) {
            event.target.releasePointerCapture(event.pointerId);
        }
        if (marqueeStart) {
            marqueeStart = null;
            if (marqueeSelectionBox) {
                marqueeSelectionBox.style.display = "none";
            }
            if (selectedShape && !selectedShape.hidden && !selectedShape.locked) {
                createHandlesForShape(selectedShape);
            }
        }

        if (endpointSnapIndicator) {
            endpointSnapIndicator.style.display = "none";
        }

        if (!dragging) {
            hideSnapTarget();
            return;
        }

        // Keep a reference before clearing the active drag.
        const completedDrag = dragging;

        // Remove the temporary snap preview.
        hideSnapTarget();

        // If the dragged handle was released on another handle,
        // create a persistent connection between the two.
        if (completedDrag.sourceHandle && completedDrag.snappedTo) {
            const targetRef = {
                shapeId: ensureShapeId(completedDrag.snappedTo.shape),
                handle: completedDrag.snappedTo.end
            };

            addHandleConnection(
                completedDrag.sourceHandle,
                targetRef
            );
        }

        if (dragging.shape?.type === "curve") {
            const shape = dragging.shape;

            shape.circumferenceGuide.style.display = "none";
            shape.horizontalGuide.style.display = "none";
            shape.verticalGuide.style.display = "none";
            shape.startRadialGuide.style.display = "none";
            shape.endRadialGuide.style.display = "none";
            shape.angleGuide.style.display = "none";
        }
        if (dragging.shape?.type === "line") {
            dragging.shape.alignedGuide.style.display = "none";
            dragging.shape.perpendicularGuide.style.display = "none";
        }
        // Hide circle and rectangle helper guides
        if (
            dragging.shape?.type === "circle" ||
            dragging.shape?.type === "rectangle"
        ) {
            dragging.shape.horizontalGuide.style.display = "none";
            dragging.shape.verticalGuide.style.display = "none";
        }
        hideAlignmentGuides();
        dragging = null;

        refreshConnectionHandles();

        updateMeasurementPanel();
        updatePropertiesPanel();
        commitHistoryAction();
    }

    workspace.addEventListener("pointerup", stopMovement);
    workspace.addEventListener("pointercancel", stopMovement);
    workspace.addEventListener("pointerleave", () => {
        if (gridHoverMarker) gridHoverMarker.style.display = "none";
        if (endpointSnapIndicator) endpointSnapIndicator.style.display = "none";
        hideAlignmentGuides();
    });

    // ========================================================================
    // 14. LAYERS PANEL (WITH FIX FOR LOCK ICON BUG)
    // ========================================================================
    function renderLayers() {
        if (!layerCount || !layerList) return;

        layerCount.textContent = shapes.length;

        if (shapes.length === 0) {
            const empty = document.createElement("p");
            empty.className = "empty-layers";
            empty.textContent = "No layers yet";
            layerList.replaceChildren(empty);
            return;
        }

        const fragment = document.createDocumentFragment();
        [...shapes].reverse().forEach(shape => {
            const index = shapes.indexOf(shape);
            const isSelected = selectedShapes.includes(shape) || selectedShape === shape;
            const type = String(shape.type || "shape");
            const name = String(shape.name || (type.charAt(0).toUpperCase() + type.slice(1)));
            const item = document.createElement("div");
            item.className = "layer-item";
            if (isSelected) item.classList.add("active");
            item.dataset.layerIndex = String(index);

            const nameNode = document.createElement("span");
            nameNode.className = "layer-name";
            nameNode.title = "Double click to rename";
            nameNode.textContent = name;

            const typeNode = document.createElement("span");
            typeNode.className = "layer-type";
            typeNode.textContent = type;

            const controls = document.createElement("div");
            controls.className = "layer-controls";
            const addButton = (className, action, title, label, disabled = false) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = className;
                button.dataset.layerAction = action;
                button.dataset.layerIndex = String(index);
                button.title = title;
                button.textContent = label;
                button.disabled = disabled;
                controls.appendChild(button);
                return button;
            };
            addButton("layer-move-btn", "up", "Bring forward", "↑", index === shapes.length - 1);
            addButton("layer-move-btn", "down", "Send backward", "↓", index === 0);
            addButton("layer-visibility-btn", "visibility", shape.hidden ? "Show layer" : "Hide layer", shape.hidden ? "○" : "●");

            const lockButton = addButton("layer-lock-btn", "lock", shape.locked ? "Unlock layer" : "Lock layer", "");
            const lockImage = document.createElement("img");
            lockImage.src = shape.locked ? "assets/icons/locked.svg" : "assets/icons/unlocked.svg";
            lockImage.alt = shape.locked ? "Locked" : "Unlocked";
            lockButton.appendChild(lockImage);
            addButton("layer-delete-btn", "delete", "Delete layer", "×");

            item.append(nameNode, typeNode, controls);
            fragment.appendChild(item);
        });
        layerList.replaceChildren(fragment);
    }

    function reorderShape(index, direction) {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= shapes.length) return;

        beginHistoryAction();
        const moved = shapes.splice(index, 1)[0];
        shapes.splice(targetIndex, 0, moved);

        // Re-append in new order
        shapes.forEach(shape => {
            getShapeElements(shape).forEach(el => workspace.appendChild(el));
        });

        bringHandlesToFront();
        renderLayers();
        updateSVGSource();
        commitHistoryAction();
    }

    function toggleLayerVisibility(index) {
        const shape = shapes[index];
        if (!shape) return;

        beginHistoryAction();
        shape.hidden = !shape.hidden;

        getShapeElements(shape).forEach(el => {
            el.style.visibility = shape.hidden ? "hidden" : "visible";
        });

        if (shape.hidden && selectedShapes.includes(shape)) {
            selectShape(null);
        }

        renderLayers();
        updateSVGSource();
        commitHistoryAction();
    }

    function toggleLayerLock(index) {
        const shape = shapes[index];
        if (!shape) return;

        beginHistoryAction();
        shape.locked = !shape.locked;

        if (shape.locked) {
            shape.handles?.forEach(h => h.remove());
            shape.handles = [];
        } else if (selectedShape === shape) {
            createHandlesForShape(shape);
        }

        renderLayers();
        commitHistoryAction();
    }

    layerList?.addEventListener("click", event => {
        const moveBtn = event.target.closest(".layer-move-btn");
        const visibilityBtn = event.target.closest(".layer-visibility-btn");
        const lockBtn = event.target.closest(".layer-lock-btn");
        const deleteBtn = event.target.closest(".layer-delete-btn");

        if (visibilityBtn) {
            event.preventDefault();
            event.stopPropagation();
            toggleLayerVisibility(Number(visibilityBtn.dataset.layerIndex));
            return;
        }

        if (lockBtn) {
            event.preventDefault();
            event.stopPropagation();
            toggleLayerLock(Number(lockBtn.dataset.layerIndex));
            return;
        }


        if (deleteBtn) {
            event.preventDefault();
            event.stopPropagation();

            const idx = Number(deleteBtn.dataset.layerIndex);
            const shape = shapes[idx];

            if (shape) {
                const targets = getSymmetryGroupMembers(shape);

                beginHistoryAction();

                targets.forEach(member => removeShape(member));

                shapes = shapes.filter(
                    member => !targets.includes(member)
                );

                selectShape(null);
                renderLayers();
                updateSVGSource();
                commitHistoryAction();

                showToast("Deleted shape group", "info");
            }

            return;
        }


        if (moveBtn) {
            event.preventDefault();
            event.stopPropagation();
            const idx = Number(moveBtn.dataset.layerIndex);
            const dir = moveBtn.dataset.layerAction === "up" ? 1 : -1;
            reorderShape(idx, dir);
            return;
        }

        const layerRow = event.target.closest(".layer-item");
        if (layerRow) {
            const idx = Number(layerRow.dataset.layerIndex);
            if (shapes[idx]) selectShape(shapes[idx], event.shiftKey);
        }
    });

    // Rename Layer
    layerList?.addEventListener("dblclick", event => {
        const nameEl = event.target.closest(".layer-name");
        if (!nameEl) return;

        const row = nameEl.closest(".layer-item");
        const idx = Number(row.dataset.layerIndex);
        const shape = shapes[idx];
        if (!shape) return;

        const original = shape.name || shape.type;
        const input = document.createElement("input");
        input.type = "text";
        input.value = original;
        input.style.width = "100px";

        function saveName() {
            const val = input.value.trim();
            shape.name = val || original;
            renderLayers();
        }

        input.addEventListener("blur", saveName);
        input.addEventListener("keydown", e => {
            if (e.key === "Enter") saveName();
            if (e.key === "Escape") renderLayers();
        });

        nameEl.replaceWith(input);
        input.focus();
        input.select();
    });

    // ========================================================================
    // 15. PROPERTIES & MEASUREMENTS PANELS
    // ========================================================================
    function updatePropertiesPanel() {
        if (!propertiesFields) return;

        if (!selectedShape) {
            if (propertiesSelection) propertiesSelection.textContent = "No selection";
            propertiesFields.innerHTML = `<p>Select a shape to edit its properties</p>`;
            return;
        }

        const shape = selectedShape;
        if (propertiesSelection) {
            propertiesSelection.textContent = shape.name || shape.type;
        }

        const rawStrokeWidth = shape.type === "line" ? shape.width : shape.strokeWidth;
        const strokeWidth = Number.isFinite(Number(rawStrokeWidth))
            ? Math.max(0.1, Math.min(5, Number(rawStrokeWidth)))
            : 2;
        const safeStrokeColor = /^#[0-9a-f]{6}$/i.test(String(shape.color || ""))
            ? String(shape.color)
            : "#ffffff";
        const isFillable =
            shape.type === "circle" ||
            shape.type === "ellipse" ||
            shape.type === "rectangle" ||
            shape.type === "path";

        let html = `
            <div class="property-group">
                <h4>Stroke</h4>
                <div class="property-field">
                    <span>Color</span>
                    <input type="color" data-style="stroke-color" value="${safeStrokeColor}">
                </div>
                <div class="property-field">
                    <span>Width</span>
                    <input type="number" data-style="stroke-width" min="0.1" max="5" step="0.1" value="${strokeWidth}">
                </div>
            </div>
        `;

        if (isFillable) {
            const fillEnabled = shape.fill !== "none";
            const rawFillColor = fillEnabled ? shape.fill : shape.fillColor;
            const fillColor = /^#[0-9a-f]{6}$/i.test(String(rawFillColor || ""))
                ? String(rawFillColor)
                : "#ffffff";

            html += `
                <div class="property-group">
                    <h4>Fill</h4>
                    <div class="property-inline-row">
                        <div class="property-field">
                            <span>Color</span>
                            <input type="color" data-style="fill-color" value="${fillColor}" ${!fillEnabled ? "disabled" : ""}>
                        </div>
                        <label class="property-checkbox">
                            <input type="checkbox" data-style="fill-toggle" ${fillEnabled ? "checked" : ""}>
                            <span>Enabled</span>
                        </label>
                    </div>
                </div>
            `;
        }

        if (shape.type === "path") {
            html += `
                <div class="property-group">
                    <h4>Path Options</h4>
                    <div class="property-field">
                        <span>Vertices</span>
                        <span>${shape.points?.length || 0} pts</span>
                    </div>
                    <label class="property-checkbox" style="margin-top: 4px;">
                        <input type="checkbox" data-style="path-curve-toggle" ${shape.curved ? "checked" : ""}>
                        <span>Smooth curve mode</span>
                    </label>
                </div>
            `;
        }

        propertiesFields.innerHTML = html;
    }

    propertiesFields?.addEventListener("change", event => {
        const input = event.target;
        if (!input.matches("[data-style]") || !selectedShape || selectedShape.locked || selectedShape.hidden) return;

        beginHistoryAction();
        const shape = selectedShape;
        const style = input.dataset.style;

        if (style === "stroke-color") {
            shape.color = input.value;
            if (shape.type === "path") updatePathShape(shape);
            else shape.element.setAttribute("stroke", shape.color);
        } else if (style === "stroke-width") {
            const val = Math.max(0.1, Math.min(5, Number(input.value) || 2));
            if (shape.type === "line") {
                shape.width = val;
                shape.element.setAttribute("stroke-width", val);
            } else if (shape.type === "path") {
                shape.strokeWidth = val;
                updatePathShape(shape);
            } else {
                shape.strokeWidth = val;
                shape.element.setAttribute("stroke-width", val);
            }
        } else if (style === "fill-toggle") {
            shape.fill = input.checked ? (shape.fillColor || "#ffffff") : "none";
            shape.element.setAttribute("fill", shape.fill);
            updatePropertiesPanel();
        } else if (style === "fill-color") {
            shape.fillColor = input.value;
            shape.fill = input.value;
            shape.element.setAttribute("fill", shape.fill);
        } else if (style === "path-curve-toggle") {
            shape.curved = input.checked;
            updatePathShape(shape);
        }

        updateSVGSource();
        commitHistoryAction();
    });

    function createMeasurementInput(label, value, fieldKey, editable = true) {
        const formatted = Number(Number(value).toFixed(2));
        return `
            <div class="measurement-field">
                <label>${label}</label>
                <input type="number" step="0.1" ${editable ? "" : "readonly disabled"} data-measurement="${fieldKey}" value="${formatted}">
            </div>
        `;
    }

    function updateMeasurementPanel() {
        if (!measurementFields) return;

        if (!selectedShape) {
            if (measurementSelection) measurementSelection.textContent = "No selection";
            measurementFields.innerHTML = `<p>Select a shape to view measurements</p>`;
            return;
        }

        const shape = selectedShape;
        if (measurementSelection) {
            measurementSelection.textContent = shape.name || shape.type;
        }

        let html = "";

        if (shape.type === "line") {
            const len = Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1);
            html += createMeasurementInput("X1", shape.x1, "x1");
            html += createMeasurementInput("Y1", shape.y1, "y1");
            html += createMeasurementInput("X2", shape.x2, "x2");
            html += createMeasurementInput("Y2", shape.y2, "y2");
            html += createMeasurementInput("Length", len, "length");
        } else if (shape.type === "curve") {
            html += createMeasurementInput("Center X", shape.cx, "cx");
            html += createMeasurementInput("Center Y", shape.cy, "cy");
            html += createMeasurementInput("Radius", shape.radius, "radius");
            html += createMeasurementInput("Start (°)", shape.startAngle * (180 / Math.PI), "startDeg");
            html += createMeasurementInput("End (°)", shape.endAngle * (180 / Math.PI), "endDeg");
        } else if (shape.type === "ellipse-arc") {
            html += createMeasurementInput("Center X", shape.cx, "cx");
            html += createMeasurementInput("Center Y", shape.cy, "cy");
            html += createMeasurementInput("Radius X", shape.rx, "rx");
            html += createMeasurementInput("Radius Y", shape.ry, "ry");

            html += createMeasurementInput(
                "Start (°)",
                shape.startAngle * (180 / Math.PI),
                "startDeg"
            );

            html += createMeasurementInput(
                "End (°)",
                shape.endAngle * (180 / Math.PI),
                "endDeg"
            );
        } else if (shape.type === "circle") {
            html += createMeasurementInput("Center X", shape.cx, "cx");
            html += createMeasurementInput("Center Y", shape.cy, "cy");
            html += createMeasurementInput("Radius", shape.radius, "radius");
            html += createMeasurementInput("Diameter", shape.radius * 2, "diameter");
        } else if (shape.type === "ellipse") {
            html += createMeasurementInput("Center X", shape.cx, "cx");
            html += createMeasurementInput("Center Y", shape.cy, "cy");
            html += createMeasurementInput("Radius X", shape.rx, "rx");
            html += createMeasurementInput("Radius Y", shape.ry, "ry");
            html += createMeasurementInput("Width", shape.rx * 2, "ellipse-width");
            html += createMeasurementInput("Height", shape.ry * 2, "ellipse-height");
        } else if (shape.type === "rectangle") {
            html += createMeasurementInput("X", shape.x, "x");
            html += createMeasurementInput("Y", shape.y, "y");
            html += createMeasurementInput("Width", shape.width, "width");
            html += createMeasurementInput("Height", shape.height, "height");
        } else if (shape.type === "path") {
            const b = getAlignmentBounds(shape);
            if (b) {
                html += createMeasurementInput("Min X", b.left, "left", false);
                html += createMeasurementInput("Min Y", b.top, "top", false);
                html += createMeasurementInput("Width", b.right - b.left, "width", false);
                html += createMeasurementInput("Height", b.bottom - b.top, "height", false);
            }
            html += createMeasurementInput("Vertices", shape.points?.length || 0, "vertices", false);
            html += createMeasurementInput("Holes", shape.holes?.length || 0, "holes", false);
        }

        measurementFields.innerHTML = html;
    }

    measurementFields?.addEventListener("input", event => {
        const input = event.target;
        const key = input.dataset.measurement;
        const val = Number(input.value);
        if (input.value.trim() === "") return;

        if (!key || !Number.isFinite(val) || !selectedShape ||
            selectedShape.locked || selectedShape.hidden) return;

        beginHistoryAction();
        const shape = selectedShape;

        if (shape.type === "line") {
            if (key === "x1") shape.x1 = val;
            if (key === "y1") shape.y1 = val;
            if (key === "x2") shape.x2 = val;
            if (key === "y2") shape.y2 = val;

            if (key === "length") {
                const dx = shape.x2 - shape.x1;
                const dy = shape.y2 - shape.y1;
                const oldLength = Math.hypot(dx, dy);
                const newLength = Math.max(0, val);

                const midX = (shape.x1 + shape.x2) / 2;
                const midY = (shape.y1 + shape.y2) / 2;

                if (oldLength > 0.0001) {
                    const scale = newLength / oldLength;

                    const halfDX = (dx * scale) / 2;
                    const halfDY = (dy * scale) / 2;

                    shape.x1 = midX - halfDX;
                    shape.y1 = midY - halfDY;
                    shape.x2 = midX + halfDX;
                    shape.y2 = midY + halfDY;
                } else {
                    // A zero-length line expands horizontally.
                    shape.x1 = midX - newLength / 2;
                    shape.x2 = midX + newLength / 2;
                }
            }

            updateLine(shape);
        } else if (shape.type === "curve") {
            if (key === "cx") shape.cx = val;
            if (key === "cy") shape.cy = val;
            if (key === "radius") shape.radius = Math.max(0.2, val);
            if (key === "startDeg") shape.startAngle = val * (Math.PI / 180);
            if (key === "endDeg") shape.endAngle = val * (Math.PI / 180);
            updateCurve(shape);
        } else if (shape.type === "ellipse-arc") {

            if (key === "cx") shape.cx = val;
            if (key === "cy") shape.cy = val;

            if (key === "rx") shape.rx = Math.max(0.2, val);
            if (key === "ry") shape.ry = Math.max(0.2, val);

            if (key === "startDeg") {
                shape.startAngle = val * (Math.PI / 180);
            }

            if (key === "endDeg") {
                shape.endAngle = val * (Math.PI / 180);
            }

            updateEllipseArc(shape);

        } else if (shape.type === "circle") {
            if (key === "cx") shape.cx = val;
            if (key === "cy") shape.cy = val;

            if (key === "radius") {
                shape.radius = Math.max(0.2, val);
            }

            if (key === "diameter") {
                shape.radius = Math.max(0.2, val / 2);
            }

            updateBasicShape(shape);

        } else if (shape.type === "ellipse") {
            if (key === "cx") shape.cx = val;
            if (key === "cy") shape.cy = val;

            if (key === "rx") shape.rx = Math.max(0.2, val);
            if (key === "ry") shape.ry = Math.max(0.2, val);

            if (key === "ellipse-width") {
                shape.rx = Math.max(0.2, val / 2);
            }

            if (key === "ellipse-height") {
                shape.ry = Math.max(0.2, val / 2);
            }

            updateBasicShape(shape);

        } else if (shape.type === "rectangle") {
            if (key === "x") shape.x = val;
            if (key === "y") shape.y = val;
            if (key === "width") shape.width = Math.max(0.2, val);
            if (key === "height") shape.height = Math.max(0.2, val);
            updateBasicShape(shape);
        }

    });

    measurementFields?.addEventListener("change", () => {
        commitHistoryAction();
        updateMeasurementPanel();
    });

    // ========================================================================
    // 16. ALIGNMENT, TRANSFORM, DUPLICATE & FLIP TOOLS
    // ========================================================================
    function alignSelectedShapes(direction) {
        const targets = selectedShapes.length ? selectedShapes : (selectedShape ? [selectedShape] : []);
        if (targets.length === 0) return;

        beginHistoryAction();

        if (targets.length === 1) {
            // Align single shape to 24×24 workspace boundaries
            const shape = targets[0];
            const b = getAlignmentBounds(shape);
            if (!b) return;

            const w = b.right - b.left;
            const h = b.bottom - b.top;
            let dx = 0;
            let dy = 0;

            if (direction === "align-left") dx = -b.left;
            if (direction === "align-center-x") dx = 12 - (b.left + w / 2);
            if (direction === "align-right") dx = 24 - b.right;
            if (direction === "align-top") dy = -b.top;
            if (direction === "align-middle-y") dy = 12 - (b.top + h / 2);
            if (direction === "align-bottom") dy = 24 - b.bottom;

            translateShape(shape, dx, dy);
        } else {
            // Multi-shape alignment
            const allBounds = targets.map(getAlignmentBounds).filter(Boolean);
            const minX = Math.min(...allBounds.map(b => b.left));
            const maxX = Math.max(...allBounds.map(b => b.right));
            const centerX = (minX + maxX) / 2;

            const minY = Math.min(...allBounds.map(b => b.top));
            const maxY = Math.max(...allBounds.map(b => b.bottom));
            const centerY = (minY + maxY) / 2;

            targets.forEach(shape => {
                const b = getAlignmentBounds(shape);
                if (!b) return;
                let dx = 0;
                let dy = 0;

                if (direction === "align-left") dx = minX - b.left;
                if (direction === "align-center-x") dx = centerX - (b.left + (b.right - b.left) / 2);
                if (direction === "align-right") dx = maxX - b.right;
                if (direction === "align-top") dy = minY - b.top;
                if (direction === "align-middle-y") dy = centerY - (b.top + (b.bottom - b.top) / 2);
                if (direction === "align-bottom") dy = maxY - b.bottom;

                translateShape(shape, dx, dy);
            });
        }

        commitHistoryAction();
        showToast("Shapes aligned", "info");
    }

    function translateShape(shape, dx, dy) {
        if (shape.type === "line") {
            shape.x1 += dx; shape.y1 += dy;
            shape.x2 += dx; shape.y2 += dy;
            updateLine(shape);
        } else if (shape.type === "curve" || shape.type === "circle") {
            shape.cx += dx; shape.cy += dy;
            if (shape.type === "curve") updateCurve(shape);
            else updateBasicShape(shape);
        } else if (shape.type === "rectangle") {
            shape.x += dx; shape.y += dy;
            updateBasicShape(shape);
        } else if (shape.type === "path") {
            shape.points.forEach(p => { p.x += dx; p.y += dy; });
            (shape.holes || []).forEach(h => {
                const pts = Array.isArray(h) ? h : h.points;
                pts.forEach(p => { p.x += dx; p.y += dy; });
            });
            updatePathShape(shape);
        }
    }

    function flipSelectedShapes(axis) {
        const targets = selectedShapes.length ? selectedShapes : (selectedShape ? [selectedShape] : []);
        if (!targets.length) return;

        beginHistoryAction();

        targets.forEach(shape => {
            const b = getAlignmentBounds(shape);
            if (!b) return;
            const midX = (b.left + b.right) / 2;
            const midY = (b.top + b.bottom) / 2;

            if (axis === "h") {
                if (shape.type === "line") {
                    shape.x1 = midX - (shape.x1 - midX);
                    shape.x2 = midX - (shape.x2 - midX);
                    updateLine(shape);
                } else if (shape.type === "curve") {
                    // Reflect the arc around its own vertical centre line (x = cx).
                    // Keep the circular centre and radius unchanged.
                    // Swap the reflected endpoints so the arc size and direction remain correct.
                    const oldStartAngle = shape.startAngle;
                    const oldEndAngle = shape.endAngle;

                    shape.startAngle = Math.PI - oldEndAngle;
                    shape.endAngle = Math.PI - oldStartAngle;

                    updateCurve(shape);
                } else if (shape.type === "circle") {
                    shape.cx = midX - (shape.cx - midX);
                    updateBasicShape(shape);
                } else if (shape.type === "rectangle") {
                    shape.x = midX - (shape.x + shape.width - midX);
                    updateBasicShape(shape);
                } else if (shape.type === "path") {
                    shape.points.forEach(p => { p.x = midX - (p.x - midX); });
                    (shape.holes || []).forEach(h => {
                        const pts = Array.isArray(h) ? h : h.points;
                        pts.forEach(p => { p.x = midX - (p.x - midX); });
                    });
                    updatePathShape(shape);
                }
            } else if (axis === "v") {
                if (shape.type === "line") {
                    shape.y1 = midY - (shape.y1 - midY);
                    shape.y2 = midY - (shape.y2 - midY);
                    updateLine(shape);
                } else if (shape.type === "curve") {
                    // Reflect the arc around its own horizontal centre line (y = cy).
                    // Keep the circular centre and radius unchanged.
                    // Swap the reflected endpoints so the arc size and direction remain correct.
                    const oldStartAngle = shape.startAngle;
                    const oldEndAngle = shape.endAngle;

                    shape.startAngle = -oldEndAngle;
                    shape.endAngle = -oldStartAngle;

                    updateCurve(shape);
                } else if (shape.type === "circle") {
                    shape.cy = midY - (shape.cy - midY);
                    updateBasicShape(shape);
                } else if (shape.type === "rectangle") {
                    shape.y = midY - (shape.y + shape.height - midY);
                    updateBasicShape(shape);
                } else if (shape.type === "path") {
                    shape.points.forEach(p => { p.y = midY - (p.y - midY); });
                    (shape.holes || []).forEach(h => {
                        const pts = Array.isArray(h) ? h : h.points;
                        pts.forEach(p => { p.y = midY - (p.y - midY); });
                    });
                    updatePathShape(shape);
                }
            }
        });

        if (selectedShape) createHandlesForShape(selectedShape);
        updateMeasurementPanel();
        updatePropertiesPanel();
        commitHistoryAction();
        showToast(`Flipped ${axis === "h" ? "horizontally" : "vertically"}`, "info");
    }

    function mirrorSelectedShapes(axis) {
        const targets = selectedShapes.length ? selectedShapes : (selectedShape ? [selectedShape] : []);
        if (!targets.length) return;

        beginHistoryAction();
        const mid = artboardSize / 2;

        targets.forEach(shape => {
            if (axis === "h") {
                if (shape.type === "line") {
                    shape.y1 = artboardSize - shape.y1;
                    shape.y2 = artboardSize - shape.y2;
                    updateLine(shape);
                } else if (shape.type === "curve") {
                    shape.cy = artboardSize - shape.cy;
                    shape.startAngle = -shape.startAngle;
                    shape.endAngle = -shape.endAngle;
                    updateCurve(shape);
                } else if (shape.type === "circle") {
                    shape.cy = artboardSize - shape.cy;
                    updateBasicShape(shape);
                } else if (shape.type === "rectangle") {
                    shape.y = artboardSize - (shape.y + shape.height);
                    updateBasicShape(shape);
                } else if (shape.type === "path") {
                    shape.points.forEach(p => { p.y = artboardSize - p.y; });
                    (shape.holes || []).forEach(h => {
                        const pts = Array.isArray(h) ? h : h.points;
                        pts.forEach(p => { p.y = artboardSize - p.y; });
                    });
                    updatePathShape(shape);
                }
            } else if (axis === "v") {
                if (shape.type === "line") {
                    shape.x1 = artboardSize - shape.x1;
                    shape.x2 = artboardSize - shape.x2;
                    updateLine(shape);
                } else if (shape.type === "curve") {
                    shape.cx = artboardSize - shape.cx;
                    shape.startAngle = Math.PI - shape.startAngle;
                    shape.endAngle = Math.PI - shape.endAngle;
                    updateCurve(shape);
                } else if (shape.type === "circle") {
                    shape.cx = artboardSize - shape.cx;
                    updateBasicShape(shape);
                } else if (shape.type === "rectangle") {
                    shape.x = artboardSize - (shape.x + shape.width);
                    updateBasicShape(shape);
                } else if (shape.type === "path") {
                    shape.points.forEach(p => { p.x = artboardSize - p.x; });
                    (shape.holes || []).forEach(h => {
                        const pts = Array.isArray(h) ? h : h.points;
                        pts.forEach(p => { p.x = artboardSize - p.x; });
                    });
                    updatePathShape(shape);
                }
            }
        });

        if (selectedShape) createHandlesForShape(selectedShape);
        updateMeasurementPanel();
        updatePropertiesPanel();
        commitHistoryAction();
        showToast(`Mirrored ${axis === "h" ? "horizontally" : "vertically"} across artboard`, "info");
    }


    function mirrorAcrossCustomAxis() {
        if (!customMirrorAxes.length) {
            showToast("No custom mirror axis set.", "warning");
            return;
        }

        const axis = customMirrorAxes[customMirrorAxes.length - 1];

        const targets = selectedShapes.length
            ? selectedShapes
            : (selectedShape ? [selectedShape] : []);

        if (!targets.length) return;

        beginHistoryAction();

        targets.forEach(shape => {
            const data = getShapeData(shape);

            reflectShapeData(data, axis);

            Object.assign(shape, data);

            updateSymmetryMember(shape);
        });

        if (selectedShape) {
            createHandlesForShape(selectedShape);
        }

        updateMeasurementPanel();
        updatePropertiesPanel();
        commitHistoryAction();

        showToast("Mirrored across custom axis", "success");
    }


    function duplicateAndMirrorSelectedShapes() {
        const targets = selectedShapes.length ? selectedShapes : (selectedShape ? [selectedShape] : []);
        if (!targets.length) return;

        duplicateSelectedShapes();
        if (customMirrorAxes.length) {
            mirrorAcrossCustomAxis();
        } else {
            mirrorSelectedShapes("v");
        }
    }

    function removeShape(shape) {
        shape.handles?.forEach(h => h.remove());
        shape.handles = [];
        getShapeElements(shape).forEach(el => el.remove());
    }

    function duplicateSelectedShapes() {
        const targets = selectedShapes.length ? selectedShapes : (selectedShape ? [selectedShape] : []);
        if (!targets.length) return;

        beginHistoryAction();
        const created = [];

        targets.forEach(shape => {
            const data = {};
            Object.keys(shape).forEach(k => {
                if (!shapeDOMKeys.has(k)) data[k] = structuredClone(shape[k]);
            });

            // Offset copy (preserves path points AND cutout holes)
            if (data.type === "line") {
                data.x1 += COPY_OFFSET; data.x2 += COPY_OFFSET;
                data.y1 += COPY_OFFSET; data.y2 += COPY_OFFSET;
            } else if (
                data.type === "curve" ||
                data.type === "circle" ||
                data.type === "ellipse"
            ) {
                data.cx += COPY_OFFSET; data.cy += COPY_OFFSET;
            } else if (data.type === "rectangle") {
                data.x += COPY_OFFSET; data.y += COPY_OFFSET;
            } else if (data.type === "path") {
                data.points = (data.points || []).map(p => ({ x: p.x + COPY_OFFSET, y: p.y + COPY_OFFSET }));
                data.holes = (data.holes || []).map(h => {
                    const pts = Array.isArray(h) ? h : h.points;
                    const mapped = (pts || []).map(p => ({ x: p.x + COPY_OFFSET, y: p.y + COPY_OFFSET }));
                    return Array.isArray(h) ? mapped : { ...h, points: mapped };
                });
            }

            const newShape = createShapeFromCopy(data);
            if (newShape) created.push(newShape);
        });

        selectedShapes = created;
        selectedShape = created[0] || null;
        renderLayers();
        updateSVGSource();
        commitHistoryAction();
        showToast("Duplicated selection", "success");
    }

    function createShapeFromCopy(data, preserveId = false) {
        let shape;

        // Rebuilding or duplicating an existing shape must not create a new
        // live-symmetry group. Its symmetry members are already in the data.
        const wasCreatingShapeCopy = isCreatingShapeCopy;
        isCreatingShapeCopy = true;

        try {
            if (data.type === "line") {
                createLine(data.x1, data.y1);
                shape = shapes[shapes.length - 1];
                Object.assign(shape, data);
                updateLine(shape);
            } else if (data.type === "curve") {
                createCurve(data.cx, data.cy);
                shape = shapes[shapes.length - 1];
                Object.assign(shape, data);
                updateCurve(shape);
            } else if (data.type === "ellipse-arc") {
                createEllipseArc(data.cx, data.cy);
                shape = shapes[shapes.length - 1];
                Object.assign(shape, data);
                updateEllipseArc(shape);
            } else if (
                data.type === "circle" ||
                data.type === "ellipse" ||
                data.type === "rectangle"
            ) {
                createOtherShape(data.type, 12, 12);
                shape = shapes[shapes.length - 1];
                Object.assign(shape, data);
                updateBasicShape(shape);
            } else if (data.type === "path") {
                const el = document.createElementNS(SVG_NS, "path");

                shape = {
                    ...structuredClone(data),
                    element: el,
                    handles: []
                };

                workspace.appendChild(el);
                shapes.push(shape);

                updatePathShape(shape);
            }

            if (shape) {
                shape.id = preserveId && data.id
                    ? data.id
                    : crypto.randomUUID();
            }
        } finally {
            isCreatingShapeCopy = wasCreatingShapeCopy;
        }

        return shape;
    }

    mirrorAxisModeSelect?.addEventListener("change", () => {
        if (mirrorAxisCountInput) mirrorAxisCountInput.disabled = mirrorAxisModeSelect.value !== "uniform";
    });
    if (mirrorAxisCountInput) mirrorAxisCountInput.disabled = mirrorAxisModeSelect?.value !== "uniform";

    transformToolbar?.addEventListener("click", event => {
        const btn = event.target.closest(".tool-action-btn");
        if (!btn) return;
        const action = btn.dataset.action;

        if (action.startsWith("align-")) alignSelectedShapes(action);
        else if (action === "flip-h") flipSelectedShapes("h");
        else if (action === "flip-v") flipSelectedShapes("v");
        else if (action === "custom-mirror-axis") {
            isPlacingMirrorAxis = !isPlacingMirrorAxis;
            mirrorAxisPlacementPoints = [];

            btn.classList.toggle("active", isPlacingMirrorAxis);

            if (isPlacingMirrorAxis) {
                showToast(mirrorAxisModeSelect?.value === "uniform"
                    ? "Click a centre point, then a direction/length point."
                    : "Click two endpoints to place a custom mirror axis", "info");
            } else {
                if (historyBeforeAction) commitHistoryAction();
                showToast("Custom mirror tool canceled", "info");
            }
        }

        else if (action === "custom-mirror") mirrorAcrossCustomAxis();
        else if (action === "duplicate-mirror") duplicateAndMirrorSelectedShapes();
        else if (action === "duplicate") duplicateSelectedShapes();
        else if (action === "bring-front") {
            if (selectedShape) {
                const idx = shapes.indexOf(selectedShape);
                if (idx !== -1 && idx < shapes.length - 1) reorderShape(idx, 1);
            }
        }
    });
    clearCustomAxisBtn?.addEventListener("click", () => {
        const hasLinkedSymmetry = shapes.some(shape => shape.symmetryGroupId);
        if (customMirrorAxes.length || hasLinkedSymmetry) beginHistoryAction();

        // Clearing the custom axis also releases every generated symmetry
        // member from its group. Keep the current geometry untouched so each
        // former mirror copy becomes an independently editable shape.
        shapes.forEach(shape => {
            delete shape.symmetryGroupId;
            delete shape.symmetryMember;
            delete shape.symmetryTransforms;
        });

        customMirrorAxes = [];
        selectedCustomAxisGroupId = null;
        mirrorAxisPlacementPoints = [];
        isPlacingMirrorAxis = false;
        customAxisDrag = null;
        customMirrorToolBtn?.classList.remove("active");
        renderCustomMirrorAxes();

        // The previous symmetry group may still be selected. Re-select the
        // primary shape after removing group metadata so its copies are no
        // longer dragged together.
        if (selectedShape) {
            selectShape(selectedShape);
        }

        if (historyBeforeAction) commitHistoryAction();
        showToast(
            hasLinkedSymmetry
                ? "Custom mirror axis removed; mirror copies are now independent"
                : "Custom mirror axis removed",
            "success"
        );
    });

    liveSymmetryHCheckbox?.addEventListener("change", e => {
        liveSymmetryH = e.target.checked;
        showToast(`Horizontal live symmetry ${liveSymmetryH ? "enabled" : "disabled"}`, "info");
    });

    liveSymmetryVCheckbox?.addEventListener("change", e => {
        liveSymmetryV = e.target.checked;
        showToast(`Vertical live symmetry ${liveSymmetryV ? "enabled" : "disabled"}`, "info");
    });


    deleteButton?.addEventListener("click", () => {
        const targets = getSelectedShapesForDeletion();

        if (!targets.length) return;

        beginHistoryAction();

        targets.forEach(shape => removeShape(shape));

        shapes = shapes.filter(shape => !targets.includes(shape));

        selectShape(null);
        renderLayers();
        updateSVGSource();
        commitHistoryAction();

        showToast("Deleted shape group(s)", "info");
    });


    // ========================================================================
    // 17. SVG SOURCE CODE & ROBUST PARSER
    // ========================================================================
    function formatSVGNumber(value) {
        return Number(Number(value).toFixed(3)).toString();
    }

    function generateSVG(colorMode = "original") {
        return generateSVGFromShapes(shapes, colorMode);
    }


    function generateSVGFromShapes(
        sourceShapes,
        colorMode = "original",
        overrideColor = null
    ) {
        const artwork = [];

        sourceShapes.forEach(shape => {
            if (shape.hidden) return;

            let strokeColor = shape.color;

            if (colorMode === "white") {
                strokeColor = "#FFFFFF";
            } else if (colorMode === "black") {
                strokeColor = "#000000";
            } else if (colorMode === "accent") {
                strokeColor = document.body.getAttribute("data-accent") || "#ff0077";
            }

            // Apply gallery preview color only when requested
            if (overrideColor) {
                strokeColor = overrideColor;
            }

            // Keep filled shapes consistent with the export color
            let fillColor = shape.fill || "none";

            if (fillColor !== "none" && (colorMode !== "original" || overrideColor)) {
                fillColor = strokeColor;
            }

            if (shape.type === "line") {

                artwork.push(
                    `    <line x1="${formatSVGNumber(shape.x1)}" y1="${formatSVGNumber(shape.y1)}" x2="${formatSVGNumber(shape.x2)}" y2="${formatSVGNumber(shape.y2)}" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.width)}" stroke-linecap="${shape.cap || "round"}"/>`
                );

            } else if (shape.type === "curve") {

                const startX = shape.cx + shape.radius * Math.cos(shape.startAngle);
                const startY = shape.cy + shape.radius * Math.sin(shape.startAngle);
                const endX = shape.cx + shape.radius * Math.cos(shape.endAngle);
                const endY = shape.cy + shape.radius * Math.sin(shape.endAngle);

                const sweep = shape.sweepFlag ?? 1;

                let delta = shape.endAngle - shape.startAngle;

                if (sweep === 1) {
                    while (delta < 0) delta += Math.PI * 2;
                    while (delta >= Math.PI * 2) delta -= Math.PI * 2;
                } else {
                    while (delta > 0) delta -= Math.PI * 2;
                    while (delta <= -Math.PI * 2) delta += Math.PI * 2;
                }

                const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;

                const pathD = `M ${formatSVGNumber(startX)} ${formatSVGNumber(startY)} A ${formatSVGNumber(shape.radius)} ${formatSVGNumber(shape.radius)} 0 ${largeArc} ${sweep} ${formatSVGNumber(endX)} ${formatSVGNumber(endY)}`;

                artwork.push(
                    `    <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}" stroke-linecap="round"/>`
                );

            } else if (shape.type === "ellipse-arc") {

                const start = getEllipseArcPoint(shape, shape.startAngle);
                const end = getEllipseArcPoint(shape, shape.endAngle);

                let delta = shape.endAngle - shape.startAngle;

                while (delta < 0) delta += Math.PI * 2;
                while (delta >= Math.PI * 2) delta -= Math.PI * 2;

                const largeArc = delta > Math.PI ? 1 : 0;

                const rotationDegrees =
                    (shape.rotation || 0) * 180 / Math.PI;

                const sweep = shape.sweepFlag ?? 1;

                const pathD =
                    `M ${formatSVGNumber(start.x)} ${formatSVGNumber(start.y)} ` +
                    `A ${formatSVGNumber(shape.rx)} ${formatSVGNumber(shape.ry)} ` +
                    `${formatSVGNumber(rotationDegrees)} ${largeArc} ${sweep} ` +
                    `${formatSVGNumber(end.x)} ${formatSVGNumber(end.y)}`;

                artwork.push(
                    `    <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}" stroke-linecap="round"/>`
                );

            } else if (shape.type === "path") {

                // Imported SVG path: preserve its original Bézier geometry
                if (typeof shape.svgPathData === "string") {

                    const transform =
                        shape.offsetX || shape.offsetY
                            ? ` transform="translate(${formatSVGNumber(shape.offsetX || 0)} ${formatSVGNumber(shape.offsetY || 0)})"`
                            : "";

                    artwork.push(
                        `    <path d="${shape.svgPathData}"${transform} fill="${fillColor}" fill-rule="evenodd" stroke="${strokeColor || "none"}" stroke-width="${formatSVGNumber(shape.strokeWidth || 2)}" stroke-linecap="round" stroke-linejoin="round"/>`
                    );

                } else {

                    const hasHoles = shape.holes && shape.holes.length > 0;
                    const outerPathData = createPathData(shape.points, shape.curved);

                    if (hasHoles) {

                        const parts = getPathParts(shape);

                        const compoundPathData = parts.map(item =>
                            createPathData(item.points, item.curved)
                        ).join(" ");

                        if (shape.fill && shape.fill !== "none") {
                            artwork.push(
                                `    <path d="${compoundPathData}" fill="${fillColor}" fill-rule="evenodd" stroke="none"/>`
                            );
                        }

                        if (shape.strokeWidth && strokeColor && strokeColor !== "none") {
                            artwork.push(
                                `    <path d="${compoundPathData}" fill="none" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`
                            );
                        }

                    } else {

                        artwork.push(
                            `    <path d="${outerPathData}" fill="${fillColor}" fill-rule="evenodd" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round"/>`
                        );

                    }
                }

            } else if (shape.type === "circle") {

                artwork.push(
                    `    <circle cx="${formatSVGNumber(shape.cx)}" cy="${formatSVGNumber(shape.cy)}" r="${formatSVGNumber(shape.radius)}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}"/>`
                );

            } else if (shape.type === "ellipse") {

                artwork.push(
                    `    <ellipse cx="${formatSVGNumber(shape.cx)}" cy="${formatSVGNumber(shape.cy)}" rx="${formatSVGNumber(shape.rx)}" ry="${formatSVGNumber(shape.ry)}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}"/>`
                );

            } else if (shape.type === "rectangle") {

                artwork.push(
                    `    <rect x="${formatSVGNumber(shape.x)}" y="${formatSVGNumber(shape.y)}" width="${formatSVGNumber(shape.width)}" height="${formatSVGNumber(shape.height)}" rx="${formatSVGNumber(shape.cornerRadius || 0)}" ry="${formatSVGNumber(shape.cornerRadius || 0)}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="${formatSVGNumber(shape.strokeWidth)}"/>`
                );

            }
        });

        return [
            `<svg xmlns="http://www.w3.org/2000/svg" width="${artboardSize}" height="${artboardSize}" viewBox="0 0 ${artboardSize} ${artboardSize}">`,
            artwork.join("\n"),
            `</svg>`
        ].join("\n");
    }

    function updateSVGSource() {
        if (!svgCode) return;
        svgCode.value = generateSVG();
    }

    function parseSVGPathSegments(d) {
        if (typeof d !== "string") {
            throw new Error("SVG path data must be a string.");
        }

        // Tokenize SVG commands and numbers.
        // Arc flags are read individually, even when written together as "01".
        const tokens = [];

        const numberRegex =
            /^[+-]?(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?/;

        const parameterCounts = {
            M: 2,
            L: 2,
            H: 1,
            V: 1,
            C: 6,
            S: 4,
            Q: 4,
            T: 2,
            A: 7
        };

        let position = 0;
        let activeCommand = null;
        let parameterIndex = 0;

        while (position < d.length) {
            const char = d[position];

            // Ignore SVG separators.
            if (/[\s,]/.test(char)) {
                position++;
                continue;
            }

            // Read an SVG command.
            if (/[a-zA-Z]/.test(char)) {
                activeCommand = char;
                parameterIndex = 0;

                tokens.push(char);
                position++;

                continue;
            }

            if (!activeCommand) {
                throw new Error("SVG path must begin with a command.");
            }

            const commandType = activeCommand.toUpperCase();

            // Arc flags are single characters.
            // This correctly separates adjacent flags such as "01".
            if (
                commandType === "A" &&
                (parameterIndex === 3 || parameterIndex === 4)
            ) {
                if (char !== "0" && char !== "1") {
                    throw new Error("Invalid SVG arc flag.");
                }

                tokens.push(char);
                position++;
            } else {
                const remaining = d.slice(position);
                const numberMatch = numberRegex.exec(remaining);

                if (!numberMatch) {
                    throw new Error(
                        `Invalid SVG path data near: "${remaining.slice(0, 10)}"`
                    );
                }

                tokens.push(numberMatch[0]);
                position += numberMatch[0].length;
            }

            parameterIndex++;

            const parameterCount = parameterCounts[commandType];

            if (parameterCount && parameterIndex >= parameterCount) {
                parameterIndex = 0;

                // Additional coordinate pairs after M become L.
                if (commandType === "M") {
                    activeCommand =
                        activeCommand === "m" ? "l" : "L";
                }
            }

            // Close-path commands do not accept parameters.
            if (commandType === "Z") {
                activeCommand = null;
                parameterIndex = 0;
            }
        }

        const segments = [];

        let i = 0;
        let command = null;

        let x = 0;
        let y = 0;

        let startX = 0;
        let startY = 0;

        let segmentCounter = 0;
        let anchorCounter = 0;
        let subpathCounter = 0;

        let currentAnchorId = null;
        let subpathStartAnchorId = null;
        let currentSubpathId = null;

        let previousControl = null;
        let previousCurveType = null;

        const isCommand = token => /^[a-zA-Z]$/.test(token);

        function readNumber() {
            if (i >= tokens.length || isCommand(tokens[i])) {
                throw new Error(
                    `Not enough parameters for SVG command "${command}".`
                );
            }

            const value = Number(tokens[i++]);

            if (!Number.isFinite(value)) {
                throw new Error("Invalid number in SVG path data.");
            }

            return value;
        }

        function hasNumbers() {
            return i < tokens.length && !isCommand(tokens[i]);
        }

        function createAnchorId() {
            return `anchor-${++anchorCounter}`;
        }

        function createSegment(type, data, startId, endId) {
            return {
                id: `segment-${++segmentCounter}`,
                type,
                command,
                subpathId: currentSubpathId,

                startAnchorId: startId,
                endAnchorId: endId,

                ...data
            };
        }

        function resetCurveControl() {
            previousControl = null;
            previousCurveType = null;
        }

        while (i < tokens.length) {
            if (isCommand(tokens[i])) {
                command = tokens[i++];
            } else if (!command) {
                throw new Error("SVG path must begin with a command.");
            }

            const relative = command === command.toLowerCase();
            const type = command.toUpperCase();

            if (!"MLHVCSQTAZ".includes(type)) {
                throw new Error(`Unsupported SVG path command: "${command}".`);
            }

            // Close the current subpath.
            if (type === "Z") {
                if (!currentAnchorId || !subpathStartAnchorId) {
                    throw new Error("Close command has no active subpath.");
                }

                segments.push(
                    createSegment(
                        "close",
                        {
                            x1: x,
                            y1: y,
                            x: startX,
                            y: startY,
                            startX,
                            startY
                        },
                        currentAnchorId,
                        subpathStartAnchorId
                    )
                );

                x = startX;
                y = startY;
                currentAnchorId = subpathStartAnchorId;

                resetCurveControl();

                // Z cannot repeat without another command.
                command = null;
                continue;
            }

            if (!hasNumbers()) {
                throw new Error(
                    `SVG command "${command}" is missing its parameters.`
                );
            }

            const ox = x;
            const oy = y;

            let segment;
            let nx;
            let ny;

            // Move and line commands.
            if (type === "M" || type === "L" || type === "T") {
                nx = readNumber();
                ny = readNumber();

                if (relative) {
                    nx += ox;
                    ny += oy;
                }

                if (type === "M") {
                    currentSubpathId = `subpath-${++subpathCounter}`;

                    const newAnchorId = createAnchorId();

                    segment = createSegment(
                        "move",
                        {
                            x1: ox,
                            y1: oy,
                            x: nx,
                            y: ny
                        },
                        null,
                        newAnchorId
                    );

                    startX = nx;
                    startY = ny;

                    currentAnchorId = newAnchorId;
                    subpathStartAnchorId = newAnchorId;

                    // Following coordinate pairs after M become L.
                    command = relative ? "l" : "L";

                    resetCurveControl();
                } else {
                    const newAnchorId = createAnchorId();

                    if (type === "T") {
                        const canReflect =
                            previousCurveType === "quadratic";

                        const cx = canReflect && previousControl
                            ? 2 * ox - previousControl.x
                            : ox;

                        const cy = canReflect && previousControl
                            ? 2 * oy - previousControl.y
                            : oy;

                        segment = createSegment(
                            "smooth-quadratic",
                            {
                                x1: ox,
                                y1: oy,
                                cx,
                                cy,
                                x: nx,
                                y: ny
                            },
                            currentAnchorId,
                            newAnchorId
                        );

                        previousControl = { x: cx, y: cy };
                        previousCurveType = "quadratic";
                    } else {
                        segment = createSegment(
                            "line",
                            {
                                x1: ox,
                                y1: oy,
                                x: nx,
                                y: ny
                            },
                            currentAnchorId,
                            newAnchorId
                        );

                        resetCurveControl();
                    }

                    currentAnchorId = newAnchorId;
                }

                x = nx;
                y = ny;
            }

            // Horizontal and vertical lines.
            else if (type === "H" || type === "V") {
                const value = readNumber();

                nx = type === "H"
                    ? (relative ? ox + value : value)
                    : ox;

                ny = type === "V"
                    ? (relative ? oy + value : value)
                    : oy;

                const newAnchorId = createAnchorId();

                segment = createSegment(
                    "line",
                    {
                        x1: ox,
                        y1: oy,
                        x: nx,
                        y: ny
                    },
                    currentAnchorId,
                    newAnchorId
                );

                x = nx;
                y = ny;
                currentAnchorId = newAnchorId;

                resetCurveControl();
            }

            // Cubic Bezier curves.
            else if (type === "C") {
                let cx1 = readNumber();
                let cy1 = readNumber();
                let cx2 = readNumber();
                let cy2 = readNumber();

                nx = readNumber();
                ny = readNumber();

                if (relative) {
                    cx1 += ox;
                    cy1 += oy;
                    cx2 += ox;
                    cy2 += oy;
                    nx += ox;
                    ny += oy;
                }

                const newAnchorId = createAnchorId();

                segment = createSegment(
                    "cubic",
                    {
                        x1: ox,
                        y1: oy,
                        cx1,
                        cy1,
                        cx2,
                        cy2,
                        x: nx,
                        y: ny
                    },
                    currentAnchorId,
                    newAnchorId
                );

                previousControl = { x: cx2, y: cy2 };
                previousCurveType = "cubic";

                x = nx;
                y = ny;
                currentAnchorId = newAnchorId;
            }

            // Smooth cubic Bezier curves.
            else if (type === "S") {
                let cx2 = readNumber();
                let cy2 = readNumber();

                nx = readNumber();
                ny = readNumber();

                if (relative) {
                    cx2 += ox;
                    cy2 += oy;
                    nx += ox;
                    ny += oy;
                }

                const canReflect =
                    previousCurveType === "cubic";

                const cx1 = canReflect && previousControl
                    ? 2 * ox - previousControl.x
                    : ox;

                const cy1 = canReflect && previousControl
                    ? 2 * oy - previousControl.y
                    : oy;

                const newAnchorId = createAnchorId();

                segment = createSegment(
                    "smooth-cubic",
                    {
                        x1: ox,
                        y1: oy,
                        cx1,
                        cy1,
                        cx2,
                        cy2,
                        x: nx,
                        y: ny
                    },
                    currentAnchorId,
                    newAnchorId
                );

                previousControl = { x: cx2, y: cy2 };
                previousCurveType = "cubic";

                x = nx;
                y = ny;
                currentAnchorId = newAnchorId;
            }

            // Quadratic Bezier curves.
            else if (type === "Q") {
                let cx = readNumber();
                let cy = readNumber();

                nx = readNumber();
                ny = readNumber();

                if (relative) {
                    cx += ox;
                    cy += oy;
                    nx += ox;
                    ny += oy;
                }

                const newAnchorId = createAnchorId();

                segment = createSegment(
                    "quadratic",
                    {
                        x1: ox,
                        y1: oy,
                        cx,
                        cy,
                        x: nx,
                        y: ny
                    },
                    currentAnchorId,
                    newAnchorId
                );

                previousControl = { x: cx, y: cy };
                previousCurveType = "quadratic";

                x = nx;
                y = ny;
                currentAnchorId = newAnchorId;
            }

            // Elliptical arc segments.
            else if (type === "A") {
                const rx = readNumber();
                const ry = readNumber();
                const rotation = readNumber();
                const largeArc = readNumber();
                const sweep = readNumber();

                nx = readNumber();
                ny = readNumber();

                if (relative) {
                    nx += ox;
                    ny += oy;
                }

                if (
                    (largeArc !== 0 && largeArc !== 1) ||
                    (sweep !== 0 && sweep !== 1)
                ) {
                    throw new Error("Invalid SVG arc flags.");
                }

                const newAnchorId = createAnchorId();

                segment = createSegment(
                    "arc",
                    {
                        x1: ox,
                        y1: oy,
                        rx: Math.abs(rx),
                        ry: Math.abs(ry),
                        rotation,
                        largeArc,
                        sweep,
                        x: nx,
                        y: ny
                    },
                    currentAnchorId,
                    newAnchorId
                );

                x = nx;
                y = ny;
                currentAnchorId = newAnchorId;

                resetCurveControl();
            }

            if (segment) {
                segments.push(segment);
            }
        }

        return segments;
    }
    function buildSVGAnchorMap(segments) {
        const anchorMap = new Map();

        function addAnchor(anchorId, x, y, segmentId, role) {
            if (!anchorId) return;

            if (!anchorMap.has(anchorId)) {
                anchorMap.set(anchorId, {
                    id: anchorId,
                    x,
                    y,
                    connectedSegments: []
                });
            }

            const anchor = anchorMap.get(anchorId);

            if (!anchor.connectedSegments.some(item => item.segmentId === segmentId && item.role === role)) {
                anchor.connectedSegments.push({
                    segmentId,
                    role
                });
            }
        }

        segments.forEach(segment => {
            // A segment's starting anchor.
            if (segment.startAnchorId) {
                addAnchor(
                    segment.startAnchorId,
                    segment.x1,
                    segment.y1,
                    segment.id,
                    "start"
                );
            }

            // A segment's ending anchor.
            if (segment.endAnchorId) {
                addAnchor(
                    segment.endAnchorId,
                    segment.x,
                    segment.y,
                    segment.id,
                    "end"
                );
            }
        });

        return Array.from(anchorMap.values());
    }

    function getInheritedSVGAttribute(element, attribute, fallback) {
        let current = element;

        while (current && current.nodeType === 1) {
            if (current.hasAttribute(attribute)) {
                return current.getAttribute(attribute);
            }

            current = current.parentElement;
        }

        return fallback;
    }
    function safeImportedSVGPaint(value, fallback) {
        const paint = String(value || "").trim();
        if (paint === "none") return "none";
        if (/^#[0-9a-f]{3,8}$/i.test(paint) ||
            /^[a-z]{1,24}$/i.test(paint) ||
            /^rgba?\([0-9.% ,/+-]+\)$/i.test(paint) ||
            /^hsla?\([0-9.% ,/+-]+\)$/i.test(paint)) {
            return paint;
        }
        return fallback;
    }

    // Bug Fix: Enhanced SVG Source Parser that accepts arbitrary paths and large arcs
    function readSVGSource() {
        const parser = new DOMParser();
        const doc = parser.parseFromString(svgCode.value, "image/svg+xml");
        if (doc.querySelector("parsererror")) {
            throw new Error("Invalid XML/SVG markup.");
        }

        const root = doc.documentElement;
        if (root.localName !== "svg") {
            throw new Error("Missing <svg> root element.");
        }

        const parsed = [];

        Array.from(root.children).forEach(el => {
            const tag = el.localName.toLowerCase();
            let stroke = getInheritedSVGAttribute(el, "stroke", "#FFFFFF");
            let fill = getInheritedSVGAttribute(el, "fill", "none");

            const strokeWidth = Math.max(
                0.1,
                Math.min(
                    5,
                    Number(getInheritedSVGAttribute(el, "stroke-width", "2")) || 2
                )
            );

            // Resolve currentColor to a visible editor color.
            if (stroke === "currentColor") {
                stroke = getInheritedSVGAttribute(el, "color", "#FFFFFF");

                if (stroke === "currentColor") stroke = "#FFFFFF";
            }

            if (fill === "currentColor") {
                fill = getInheritedSVGAttribute(el, "color", "#FFFFFF");

                if (fill === "currentColor") fill = "#FFFFFF";
            }

            // Paint attributes are copied into live editor SVG elements below.
            // Reject CSS functions and arbitrary values such as url(...) so imported
            // markup cannot attach external resources or unexpected paint servers.
            stroke = safeImportedSVGPaint(stroke, "#FFFFFF");
            fill = safeImportedSVGPaint(fill, "none");

            if (tag === "line") {
                parsed.push({
                    type: "line",
                    x1: Number(el.getAttribute("x1")) || 0,
                    y1: Number(el.getAttribute("y1")) || 0,
                    x2: Number(el.getAttribute("x2")) || 0,
                    y2: Number(el.getAttribute("y2")) || 0,
                    color: stroke,
                    strokeWidth,
                    width: strokeWidth
                });
            } else if (tag === "circle") {
                parsed.push({
                    type: "circle",
                    cx: Number(el.getAttribute("cx")) || 12,
                    cy: Number(el.getAttribute("cy")) || 12,
                    radius: Number(el.getAttribute("r")) || 2.5,
                    color: stroke,
                    fill,
                    strokeWidth
                });
            } else if (tag === "ellipse") {
                parsed.push({
                    type: "ellipse",
                    cx: Number(el.getAttribute("cx")) || 12,
                    cy: Number(el.getAttribute("cy")) || 12,
                    rx: Number(el.getAttribute("rx")) || 2.5,
                    ry: Number(el.getAttribute("ry")) || 2.5,
                    color: stroke,
                    fill,
                    strokeWidth
                });
            } else if (tag === "rect") {
                parsed.push({
                    type: "rectangle",
                    x: Number(el.getAttribute("x")) || 0,
                    y: Number(el.getAttribute("y")) || 0,
                    width: Number(el.getAttribute("width")) || 5,
                    height: Number(el.getAttribute("height")) || 4,
                    cornerRadius: parseFloat(el.getAttribute("rx")) || 0,
                    cornerRadiusY: parseFloat(el.getAttribute("ry")) || 0,
                    color: stroke,
                    fill,
                    strokeWidth
                });
            } else if (tag === "path") {
                const d = el.getAttribute("d") || "";

                if (d.trim()) {
                    const segments = parseSVGPathSegments(d);


                    // Recognize paths made entirely from connected arc segments.
                    const arcSegments = segments.filter(segment => segment.type === "arc");

                    const isArcGroup =
                        arcSegments.length >= 2 &&
                        segments.every(segment => {
                            if (segment.type === "move") return true;

                            if (segment.type === "arc") {
                                return segment.rotation === 0;
                            }

                            // Allow Z only when it closes at the existing endpoint.
                            if (segment.type === "close") {
                                const dx = segment.x - segment.x1;
                                const dy = segment.y - segment.y1;

                                return Math.hypot(dx, dy) < 0.0001;
                            }

                            return false;
                        });



                    const lineSegments = segments.filter(segment => segment.type === "line");

                    const isLineGroup =
                        fill === "none" &&
                        lineSegments.length >= 1 &&
                        segments.every(segment =>
                            segment.type === "move" || segment.type === "line"
                        );
                    // Recognize paths containing both straight lines and circular arcs.
                    // Recognize paths containing combinations of lines,
                    // circular/elliptical arcs, and Bézier curves.
                    const isMixedEditablePath =
                        fill === "none" &&
                        segments.some(segment => segment.type === "arc") &&
                        segments.some(segment =>
                            segment.type === "line" ||
                            segment.type === "cubic" ||
                            segment.type === "smooth-cubic" ||
                            segment.type === "quadratic" ||
                            segment.type === "smooth-quadratic"
                        ) &&
                        segments.every(segment =>
                            segment.type === "move" ||
                            segment.type === "line" ||
                            segment.type === "arc" ||
                            segment.type === "close" ||
                            segment.type === "cubic" ||
                            segment.type === "smooth-cubic" ||
                            segment.type === "quadratic" ||
                            segment.type === "smooth-quadratic"
                        );
                    fill === "none" &&
                        segments.some(segment => segment.type === "line") &&
                        segments.some(segment => segment.type === "arc") &&
                        segments.every(segment => {
                            if (
                                segment.type === "move" ||
                                segment.type === "line"
                            ) {
                                return true;
                            }

                            if (segment.type === "arc") {
                                return segment.rotation === 0;
                            }

                            // A closing segment can also be represented as a line.
                            return segment.type === "close";
                        });

                    if (isLineGroup) {

                        lineSegments.forEach(segment => {
                            parsed.push({
                                type: "line",
                                x1: segment.x1,
                                y1: segment.y1,
                                x2: segment.x,
                                y2: segment.y,
                                color: stroke,
                                width: strokeWidth,
                                strokeWidth
                            });
                        });

                    } else if (isMixedEditablePath) {

                        parsed.push({
                            type: "importedMixedPath",
                            segments: segments.filter(segment =>
                                segment.type === "line" ||
                                segment.type === "arc" ||
                                segment.type === "close" ||
                                segment.type === "cubic" ||
                                segment.type === "smooth-cubic" ||
                                segment.type === "quadratic" ||
                                segment.type === "smooth-quadratic"
                            ),
                            color: stroke,
                            strokeWidth
                        });

                    } else if (isArcGroup) {

                        parsed.push({
                            type: "importedArcGroup",
                            arcs: arcSegments,
                            originalPathData: d,
                            color: stroke,
                            fill,
                            strokeWidth
                        });

                    } else if (
                        segments.length === 2 &&
                        segments[0].type === "move" &&
                        segments[1].type === "arc" &&
                        segments[1].rotation === 0
                    ) {
                        const arc = segments[1];

                        if (Math.abs(arc.rx - arc.ry) < 0.0001) {
                            parsed.push({
                                type: "importedArc",
                                startX: arc.x1,
                                startY: arc.y1,
                                radius: arc.rx,
                                phi: arc.rotation,
                                largeArc: arc.largeArc,
                                sweep: arc.sweep,
                                endX: arc.x,
                                endY: arc.y,
                                color: stroke,
                                strokeWidth
                            });
                        } else {
                            parsed.push({
                                type: "importedEllipseArc",
                                startX: arc.x1,
                                startY: arc.y1,
                                rx: arc.rx,
                                ry: arc.ry,
                                phi: arc.rotation,
                                largeArc: arc.largeArc,
                                sweep: arc.sweep,
                                endX: arc.x,
                                endY: arc.y,
                                color: stroke,
                                strokeWidth
                            });
                        }
                    } else {
                        parsed.push({
                            type: "path",
                            svgPathData: d,
                            svgEditableSegments: segments,
                            svgAnchors: buildSVGAnchorMap(segments),
                            points: [],
                            holes: [],
                            curved: false,
                            color: stroke,
                            fill,
                            strokeWidth
                        });
                    }
                } else {
                    // Arbitrary / Compound Path: split into subpaths
                    const subpathRegex = /M\s*([-\d.]+)[,\s]+([-\d.]+)([^M]*)/gi;
                    let match;
                    let outerPoints = null;
                    const holes = [];

                    while ((match = subpathRegex.exec(d)) !== null) {
                        const startPt = { x: Number(match[1]), y: Number(match[2]) };
                        const rest = match[3] || "";
                        const pts = [startPt];
                        const ptMatches = rest.matchAll(/[L]\s*([-\d.]+)[,\s]+([-\d.]+)/gi);
                        for (const pm of ptMatches) {
                            pts.push({ x: Number(pm[1]), y: Number(pm[2]) });
                        }
                        if (pts.length >= 2) {
                            if (!outerPoints) {
                                outerPoints = pts;
                            } else {
                                holes.push({ points: pts, curved: rest.includes("Q") });
                            }
                        }
                    }

                    if (outerPoints && outerPoints.length >= 2) {
                        parsed.push({
                            type: "path",
                            points: outerPoints,
                            holes: holes,
                            curved: d.includes("Q"),
                            color: stroke,
                            fill,
                            strokeWidth
                        });
                    }
                }
            }
        });

        return parsed;
    }

    applyCodeButton?.addEventListener("click", () => {
        let parsed;
        try {
            parsed = readSVGSource();
        } catch (e) {
            showToast(`SVG Parse Error: ${e.message}`, "error");
            return;
        }

        beginHistoryAction();

        // Clear existing
        shapes.forEach(s => removeShape(s));
        shapes = [];
        selectShape(null);

        parsed.forEach(data => {

            if (data.type === "importedMixedPath") {

                let firstImportedShape = null;

                data.segments.forEach(segment => {

                    if (
                        segment.type === "line" ||
                        segment.type === "close"
                    ) {
                        const distance = Math.hypot(
                            segment.x - segment.x1,
                            segment.y - segment.y1
                        );

                        if (distance < 0.0001) return;

                        createLine(segment.x1, segment.y1);

                        const shape = shapes[shapes.length - 1];

                        shape.x1 = segment.x1;
                        shape.y1 = segment.y1;
                        shape.x2 = segment.x;
                        shape.y2 = segment.y;

                        shape.color = data.color;
                        shape.width = data.strokeWidth;
                        shape.strokeWidth = data.strokeWidth;
                        shape.importedSVGSegment = true;

                        shape.element.setAttribute(
                            "stroke-width",
                            data.strokeWidth
                        );

                        updateLine(shape);

                        if (!firstImportedShape) {
                            firstImportedShape = shape;
                        }

                        ensureShapeId(shape);

                    } else if (segment.type === "arc") {

                        const arc = arcEndpointToCenter(
                            segment.x1,
                            segment.y1,
                            segment.rx,
                            segment.ry,
                            segment.rotation || 0,
                            segment.largeArc,
                            segment.sweep,
                            segment.x,
                            segment.y
                        );

                        const isCircular =
                            Math.abs(arc.rx - arc.ry) < 0.0001;

                        if (isCircular) {
                            createCurve(arc.cx, arc.cy);
                        } else {
                            createEllipseArc(arc.cx, arc.cy);
                        }

                        const shape = shapes[shapes.length - 1];
                        const reverse = Number(segment.sweep) === 0;

                        shape.color = data.color;
                        shape.strokeWidth = data.strokeWidth;
                        shape.importedSVGSegment = true;

                        shape.strokeWidth = data.strokeWidth;

                        if (isCircular) {
                            shape.radius = arc.rx;
                            shape.startAngle = reverse
                                ? arc.endAngle
                                : arc.startAngle;
                            shape.endAngle = reverse
                                ? arc.startAngle
                                : arc.endAngle;

                            updateCurve(shape);


                        } else {
                            shape.rx = arc.rx;
                            shape.ry = arc.ry;
                            shape.startAngle = reverse
                                ? arc.endAngle
                                : arc.startAngle;
                            shape.endAngle = reverse
                                ? arc.startAngle
                                : arc.endAngle;

                            updateEllipseArc(shape);
                        }

                        if (!firstImportedShape) {
                            firstImportedShape = shape;
                        }

                        ensureShapeId(shape);

                    } else if (
                        segment.type === "cubic" ||
                        segment.type === "smooth-cubic" ||
                        segment.type === "quadratic" ||
                        segment.type === "smooth-quadratic"
                    ) {

                        let bezierPathData =
                            `M ${segment.x1} ${segment.y1} `;

                        if (
                            segment.type === "cubic" ||
                            segment.type === "smooth-cubic"
                        ) {
                            bezierPathData +=
                                `C ${segment.cx1} ${segment.cy1} ` +
                                `${segment.cx2} ${segment.cy2} ` +
                                `${segment.x} ${segment.y}`;
                        } else {
                            bezierPathData +=
                                `Q ${segment.cx} ${segment.cy} ` +
                                `${segment.x} ${segment.y}`;
                        }

                        const independentSegments =
                            parseSVGPathSegments(bezierPathData);

                        const bezierShape = createShapeFromCopy({
                            type: "path",
                            name: "Bezier Curve",

                            svgPathData: bezierPathData,
                            svgEditableSegments: independentSegments,
                            svgAnchors: buildSVGAnchorMap(
                                independentSegments
                            ),

                            points: [],
                            holes: [],
                            curved: false,

                            color: data.color,
                            fill: "none",
                            strokeWidth: data.strokeWidth,

                            offsetX: 0,
                            offsetY: 0,

                            hidden: false,
                            locked: false
                        });

                        bezierShape.importedSVGSegment = true;

                        if (!firstImportedShape) {
                            firstImportedShape = bezierShape;
                        }

                        ensureShapeId(bezierShape);
                    }


                });

                if (firstImportedShape) {
                    selectShape(firstImportedShape);
                }


            } else if (data.type === "importedArcGroup") {

                // Preserve the original fill separately when the SVG has one.
                if (data.fill && data.fill !== "none") {
                    createShapeFromCopy({
                        type: "path",
                        name: "SVG Compound Fill",
                        svgPathData: data.originalPathData,
                        points: [],
                        holes: [],
                        color: "none",
                        fill: data.fill,
                        strokeWidth: 0.1,
                        hidden: false,
                        locked: true,
                        importedFillOnly: true
                    });

                    const fillShape = shapes[shapes.length - 1];
                    fillShape.element.style.pointerEvents = "none";
                }

                let firstImportedCurve = null;

                data.arcs.forEach(arcData => {
                    const arc = arcEndpointToCenter(
                        arcData.x1,
                        arcData.y1,
                        arcData.rx,
                        arcData.ry,
                        arcData.rotation || 0,
                        arcData.largeArc,
                        arcData.sweep,
                        arcData.x,
                        arcData.y
                    );

                    const isCircular =
                        Math.abs(arc.rx - arc.ry) < 0.0001;

                    if (isCircular) {
                        createCurve(arc.cx, arc.cy);
                    } else {
                        createEllipseArc(arc.cx, arc.cy);
                    }

                    const shape = shapes[shapes.length - 1];
                    const reverse = Number(arcData.sweep) === 0;

                    shape.color = data.color;
                    shape.strokeWidth = data.strokeWidth;
                    shape.importedSVGSegment = true;

                    if (isCircular) {
                        shape.radius = arc.rx;

                        shape.startAngle = reverse
                            ? arc.endAngle
                            : arc.startAngle;

                        shape.endAngle = reverse
                            ? arc.startAngle
                            : arc.endAngle;

                        updateCurve(shape);
                    } else {
                        shape.rx = arc.rx;
                        shape.ry = arc.ry;

                        shape.startAngle = reverse
                            ? arc.endAngle
                            : arc.startAngle;

                        shape.endAngle = reverse
                            ? arc.startAngle
                            : arc.endAngle;

                        updateEllipseArc(shape);
                    }

                    if (!firstImportedCurve) {
                        firstImportedCurve = shape;
                    }

                    ensureShapeId(shape);
                });

                if (firstImportedCurve) {
                    selectShape(firstImportedCurve);
                }

            } else if (data.type === "importedArc") {

                const arc = arcEndpointToCenter(
                    data.startX,
                    data.startY,
                    data.radius,
                    data.radius,
                    data.phi || 0,
                    data.largeArc,
                    data.sweep,
                    data.endX,
                    data.endY
                );

                createCurve(arc.cx, arc.cy);

                const shape = shapes[shapes.length - 1];
                const reverse = Number(data.sweep) === 0;

                shape.radius = arc.rx;
                shape.startAngle = reverse ? arc.endAngle : arc.startAngle;
                shape.endAngle = reverse ? arc.startAngle : arc.endAngle;
                shape.color = data.color;
                shape.strokeWidth = data.strokeWidth;

                updateCurve(shape);

            } else if (data.type === "importedEllipseArc") {

                const arc = arcEndpointToCenter(
                    data.startX,
                    data.startY,
                    data.rx,
                    data.ry,
                    data.phi || 0,
                    data.largeArc,
                    data.sweep,
                    data.endX,
                    data.endY
                );

                createEllipseArc(arc.cx, arc.cy);

                const shape = shapes[shapes.length - 1];
                const reverse = Number(data.sweep) === 0;

                shape.rx = arc.rx;
                shape.ry = arc.ry;
                shape.startAngle = reverse ? arc.endAngle : arc.startAngle;
                shape.endAngle = reverse ? arc.startAngle : arc.endAngle;
                shape.color = data.color;
                shape.strokeWidth = data.strokeWidth;

                updateEllipseArc(shape);

            } else {

                if (data.type === "path") {
                    console.log("Original path:", data.svgPathData);
                    console.log("Editable segments:", data.svgEditableSegments);
                }

                createShapeFromCopy(data);
            }

        });


        renderLayers();
        updateMeasurementPanel();
        updatePropertiesPanel();
        updateSVGSource();
        bringHandlesToFront();
        commitHistoryAction();

        showToast("SVG source changes applied", "success");
    });

    copyCodeButton?.addEventListener("click", async () => {
        if (!svgCode) return;
        try {
            await navigator.clipboard.writeText(svgCode.value);
            copyCodeButton.textContent = "Copied!";
            setTimeout(() => { copyCodeButton.textContent = "Copy"; }, 1500);
            showToast("SVG copied to clipboard", "success");
        } catch (e) {
            console.error("Copy failed:", e);
        }
    });

    // ========================================================================
    // 18. EXPORT (SVG VECTOR + HIGH-RES PNG BITMAP)
    // ========================================================================
    let activeExportFormat = "svg";
    let activeExportColor = "original";
    let activeExportScale = 2; // 48px
    let exportTargetProject = null;
    let exportFromHome = false;

    topbarExportBtn?.addEventListener("click", () => {

        const activeProject = projectManager.projects.find(
            p => p.id === projectManager.activeProjectId
        );

        // Use the homepage preview project if its drawer is open.
        // Otherwise, use the editor's active project.
        exportFromHome = Boolean(selectedHomeProject);
        exportTargetProject = selectedHomeProject || activeProject;

        if (!exportTargetProject) {
            showToast("No project selected for export", "error");
            return;
        }

        activeExportColor = exportTargetProject.finishStrokeColor || "original";

        document.querySelectorAll(".export-option").forEach(option => {
            option.classList.toggle(
                "active",
                option.dataset.color === activeExportColor
            );
        });

        exportModal?.classList.add("show");
    });

    exportCancel?.addEventListener("click", () => {
        exportModal?.classList.remove("show");
    });

    exportTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            exportTabs.forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            activeExportFormat = tab.dataset.exportFormat;

            if (pngResolutionSection) {
                pngResolutionSection.style.display = activeExportFormat === "png" ? "flex" : "none";
            }
        });
    });

    exportOptions.forEach(opt => {
        opt.addEventListener("click", () => {
            exportOptions.forEach(o => o.classList.remove("active"));
            opt.classList.add("active");
            activeExportColor = opt.dataset.color;
        });
    });

    resButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            resButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            activeExportScale = Number(btn.dataset.scale) || 2;
        });
    });

    exportDownloadBtn?.addEventListener("click", () => {
        const activeProject = exportTargetProject;

        if (!activeProject?.data?.shapes) {
            showToast("Project drawing data is missing", "error");
            return;
        }

        const fileName = (activeProject.name || "icon")
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, "-");

        const galleryColor = globalIconColor?.value ||
            (document.body.classList.contains("light-theme") ? "#000000" : "#ffffff");

        const safeExportShapes = sanitizeProjectShapesForUse(activeProject.data.shapes);
        if (safeExportShapes.length !== activeProject.data.shapes.length) {
            showToast("This icon contains unsupported or unsafe drawing data and cannot be exported.", "error");
            return;
        }

        const svgString = applyGalleryStrokeStyleToSVG(
            generateSVGFromShapes(
                safeExportShapes,
                activeExportColor,
                exportFromHome && activeExportColor === "original"
                    ? galleryColor
                    : null
            )
        );

        if (activeExportFormat === "svg") {
            const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${fileName}.svg`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            exportModal.classList.remove("show");
            showToast(`Downloaded ${fileName}.svg`, "success");
        } else {
            // PNG Export via HTML Canvas
            const size = Math.round(24 * activeExportScale);
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");

            const img = new Image();
            const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
            const url = URL.createObjectURL(svgBlob);

            img.onload = () => {
                ctx.clearRect(0, 0, size, size);
                ctx.drawImage(img, 0, 0, size, size);
                URL.revokeObjectURL(url);

                canvas.toBlob(pngBlob => {
                    if (!pngBlob) return;
                    const pngUrl = URL.createObjectURL(pngBlob);
                    const a = document.createElement("a");
                    a.href = pngUrl;
                    a.download = `${fileName}-${size}x${size}.png`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
                    exportModal.classList.remove("show");
                    showToast(`Exported ${size}×${size} PNG`, "success");
                });
            };

            img.src = url;
        }
    });

    // ========================================================================
    // 19. HOMEPAGE GALLERY, TABS, SEARCH & DETAILS DRAWER
    // ========================================================================
    let iconSearchMetadata = {};

    // Load the enriched per-icon search vocabulary once. The drawer keeps its
    // existing terms as a fallback if this optional metadata file is unavailable.
    fetch("icon-metadata.json", { cache: "no-store" })
        .then(response => {
            if (!response.ok) throw new Error("Icon search metadata unavailable");
            return response.json();
        })
        .then(metadata => {
            iconSearchMetadata = metadata && typeof metadata === "object" ? metadata : {};
            invalidateIconLibraryIndex();
            if (selectedHomeProject && projectDetails?.classList.contains("show")) {
                renderProjectSearchTerms(selectedHomeProject);
            }
            if (document.getElementById("home-view-icon-library")?.style.display !== "none") {
                renderIconLibrary();
            }
        })
        .catch(() => {});

    const restrictedSearchIconPattern =
        /(?:^|[-_])(?:gun|pistol|rifle|firearm|weapon|sword|knife|dagger|machete|axe|bomb|grenade|crossbow|bow-arrow|spear|nunchucks|switchblade|taser|pepper-spray|beer|wine|martini|cocktail|cigar|cigarette|vape|cannabis|marijuana|joint|smoking|alcohol|liquor|whiskey|vodka|dice|slot-machine|casino|roulette|poker|gambling|jackpot|bet)(?:[-_]|$)/i;

    function getProjectSearchTerms(project) {
        if (!project) return [];

        const name = String(project.name || "").trim().toLowerCase();
        const metadataKey = name.replace(/\.[a-z0-9]+$/i, "").replace(/[\s_]+/g, "-");
        const categories = getProjectCategories(project);
        const savedTerms = Array.isArray(project.searchTerms) ? project.searchTerms : [];
        const provided = getIconLibraryUserMetadata("private")[normalizeLibraryIconName(name)] || {};
        const metadataTerms = iconSearchMetadata?.[metadataKey]?.ai?.searchTerms;
        const baseTerms = [name, ...categories];
        const providedTerms = [
            ...(provided.searchTerms || []),
            ...(provided.tags || []),
            ...(provided.aliases || [])
        ];

        // Do not expand search terms for restricted-content icon subjects.
        if (restrictedSearchIconPattern.test(metadataKey)) {
            return [...new Set([...savedTerms, ...baseTerms]
                .map(value => String(value).trim().toLowerCase())
                .filter(Boolean))].slice(0, 30);
        }

        const generatedTerms = Array.isArray(metadataTerms) ? metadataTerms : [];
        const tokens = metadataKey.split("-").filter(Boolean);
        const popularTokens = new Set([
            "home", "house", "user", "users", "search", "settings", "cog", "heart",
            "star", "camera", "image", "file", "folder", "mail", "message", "phone",
            "calendar", "clock", "map", "bell", "lock", "check", "plus", "minus",
            "trash", "edit", "download", "upload", "share", "menu", "arrow", "eye",
            "filter", "grid", "list"
        ]);
        const isPopular = tokens.some(token => popularTokens.has(token));
        const target = isPopular ? 30 : (generatedTerms.length >= 20 ? 22 : 15);

        const combined = [...providedTerms, ...savedTerms, ...generatedTerms, ...baseTerms];
        const unique = [];
        const seen = new Set();

        combined.forEach(value => {
            const term = String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
            if (!term || seen.has(term)) return;
            seen.add(term);
            unique.push(term);
        });

        // Preserve the most useful saved terms first, then fill from the enriched
        // Lucide metadata. Popular, widely searched icons may use up to 30 terms.
        return unique.slice(0, target);
    }


    // ========================================================================
    // ICON LIBRARY: browse every icon in the enriched Lucide metadata file.
    // This view is read-only for now; later bulk editing can build on this
    // isolated list/detail workspace without changing Gallery behavior.
    // ========================================================================
    let selectedIconLibraryName = "";
    let iconLibraryMetadataModal = null;
    let iconLibrarySavedOnly = true;
    const ICON_LIBRARY_USER_METADATA_KEY = "iconMakerUserIconMetadata";
    const ICON_LIBRARY_OFFICIAL_METADATA_KEY = "iconMakerOfficialIconMetadata";

    function normalizeLibraryIconName(value) {
        return String(value || "")
            .trim()
            .toLowerCase()
            .replace(/\.[a-z0-9]+$/i, "")
            .replace(/[\s_]+/g, "-");
    }

    function getIconLibraryProjectMap() {
        const map = new Map();
        const scores = new Map();
        // Saved only = the user's Private Gallery. All icons = creator-published
        // projects in the Official Gallery. Never use the full Lucide metadata
        // catalogue as a source of visible icons.
        const projects = iconLibrarySavedOnly
            ? (Array.isArray(projectManager?.projects) ? projectManager.projects : [])
            : (Array.isArray(OFFICIAL_GALLERY_PROJECTS) ? OFFICIAL_GALLERY_PROJECTS : []);

        const hasValues = value => normalizeCategoryList(value)
            .some(category => category !== "Uncategorized");

        const getCategorySourceScore = project => {
            if (hasValues(project.manualCategories)) return 400;
            if (project.categorySource === "manual"
                && (hasValues(project.categories) || hasValues(project.category))) return 350;
            if (hasValues(project.autoCategories)) return 250;
            if (hasValues(project.categories) || hasValues(project.category)) return 150;
            return 0;
        };

        projects.forEach(project => {
            if (project?.status !== "finished") return;
            const key = normalizeLibraryIconName(project?.name);
            if (!key) return;
            const score = getCategorySourceScore(project);
            if (!map.has(key) || score > (scores.get(key) ?? -1)) {
                map.set(key, project);
                scores.set(key, score);
            }
        });
        return map;
    }

    // The Icon Library only lists projects belonging to the selected source:
    // Private Gallery projects in Saved only, creator-published projects in All icons.
    // Lucide metadata enriches those projects but never adds unrelated icons.
    function getIconLibraryEntries() {
        const projects = iconLibrarySavedOnly
            ? (Array.isArray(projectManager?.projects) ? projectManager.projects : [])
            : (Array.isArray(OFFICIAL_GALLERY_PROJECTS) ? OFFICIAL_GALLERY_PROJECTS : []);
        const metadataByKey = new Map();
        Object.entries(iconSearchMetadata || {}).forEach(([name, record]) => {
            if (!name || !record || typeof record !== "object" || Array.isArray(record)) return;
            const key = normalizeLibraryIconName(name);
            if (key && !metadataByKey.has(key)) metadataByKey.set(key, record);
        });

        const entriesByKey = new Map();
        projects.forEach(project => {
            if (project?.status !== "finished") return;
            const name = String(project?.name || "").trim();
            const key = normalizeLibraryIconName(name);
            if (!key || entriesByKey.has(key)) return;
            entriesByKey.set(key, [name, metadataByKey.get(key) || {}]);
        });
        return [...entriesByKey.values()].sort((a, b) => a[0].localeCompare(b[0]));
    }

    function getIconLibrarySavedNames() {
        return new Set(getIconLibraryEntries()
            .map(([name]) => normalizeLibraryIconName(name))
            .filter(Boolean));
    }

    function updateIconLibrarySavedToggle() {
        if (!iconLibrarySavedToggleButton) return;
        const sourceName = iconLibrarySavedOnly ? "Private Icons" : "Official Icons";
        const nextSourceName = iconLibrarySavedOnly ? "Official Icons" : "Private Icons";
        iconLibrarySavedToggleButton.textContent = sourceName;
        iconLibrarySavedToggleButton.setAttribute("aria-pressed", String(iconLibrarySavedOnly));
        iconLibrarySavedToggleButton.setAttribute("aria-label", "Showing " + sourceName + ". Switch to " + nextSourceName + ".");
        iconLibrarySavedToggleButton.title = "Currently showing " + sourceName + ". Switch to " + nextSourceName + ".";
        const description = document.querySelector("#home-view-icon-library .icon-library-header > div p");
        if (description) {
            description.textContent = iconLibrarySavedOnly
                ? "Browse and manage the finished icons in your Private Gallery."
                : "Browse the finished icons published in your Official Gallery.";
        }
    }


    function getIconLibraryUserMetadata(source = (iconLibrarySavedOnly ? "private" : "official")) {
        const storageKey = source === "official" ? ICON_LIBRARY_OFFICIAL_METADATA_KEY : ICON_LIBRARY_USER_METADATA_KEY;
        try {
            const value = JSON.parse(localStorage.getItem(storageKey) || "{}");
            return value && typeof value === "object" && !Array.isArray(value) ? value : {};
        } catch (error) {
            console.warn("Could not load provided icon metadata:", error);
            return {};
        }
    }

    function getIconLibraryProjectNames(source) {
        const projects = source === "official"
            ? (Array.isArray(OFFICIAL_GALLERY_PROJECTS) ? OFFICIAL_GALLERY_PROJECTS : [])
            : (Array.isArray(projectManager?.projects) ? projectManager.projects : []);
        return new Set(projects.filter(project => project?.status === "finished")
            .map(project => normalizeLibraryIconName(project?.name)).filter(Boolean));
    }

    function findDuplicateTopLevelMetadataNames(source) {
        const duplicates = [];
        const seen = new Set();
        let index = 0;

        const skipWhitespace = () => {
            while (/\\s/.test(source[index] || "")) index++;
        };

        const readJsonString = () => {
            const start = index++;
            let escaped = false;
            while (index < source.length) {
                const char = source[index++];
                if (escaped) {
                    escaped = false;
                } else if (char === "\\\\") {
                    escaped = true;
                } else if (char === '"') {
                    return JSON.parse(source.slice(start, index));
                }
            }
            throw new Error("Unterminated JSON string.");
        };

        skipWhitespace();
        if (source[index] !== "{") return duplicates;
        index++;

        while (index < source.length) {
            skipWhitespace();
            if (source[index] === "}") break;
            if (source[index] !== '"') return duplicates;

            const name = readJsonString();
            const normalized = normalizeLibraryIconName(name);
            if (seen.has(normalized)) duplicates.push(name);
            else seen.add(normalized);

            skipWhitespace();
            if (source[index] !== ":") return duplicates;
            index++;

            // Skip the complete value, respecting nested objects, arrays and strings.
            let depth = 0;
            let inString = false;
            let escaped = false;
            while (index < source.length) {
                const char = source[index];
                if (inString) {
                    if (escaped) escaped = false;
                    else if (char === "\\\\") escaped = true;
                    else if (char === '"') inString = false;
                } else if (char === '"') {
                    inString = true;
                } else if (char === "{" || char === "[") {
                    depth++;
                } else if (char === "}" || char === "]") {
                    if (depth === 0) break;
                    depth--;
                } else if (char === "," && depth === 0) {
                    break;
                }
                index++;
            }

            skipWhitespace();
            if (source[index] === ",") {
                index++;
                continue;
            }
            break;
        }

        return duplicates;
    }

    function parseIconLibraryUserMetadata(input) {
        const source = String(input || "").trim();
        const knownIcons = new Map();
        [...getIconLibraryProjectNames("private"), ...getIconLibraryProjectNames("official")].forEach(key => {
            if (!knownIcons.has(key)) knownIcons.set(key, key);
        });
        const knownCategories = new Map(getAllIconCategories().map(value => [value.toLowerCase(), value]));
        const entries = [], errors = [];
        const listFields = ["categories", "tags", "aliases", "searchTerms", "useCases", "relatedConcepts"];
        const textFields = ["description", "meaning"];
        const allowedFields = new Set([...listFields, ...textFields, "svg"]);

        if (source.startsWith("{")) {
            const duplicateNames = findDuplicateTopLevelMetadataNames(source);
            if (duplicateNames.length) {
                const uniqueNames = [...new Set(duplicateNames)];
                return {
                    entries: [],
                    errors: uniqueNames.map(name => 'Icon name "' + name + '" appears more than once in this batch.')
                };
            }

            try {
                const parsed = JSON.parse(source);
                if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The JSON root must be an object.");
                Object.entries(parsed).forEach(([iconName, data]) => {
                    const key = normalizeLibraryIconName(iconName);
                    const canonicalName = knownIcons.get(key);
                    if (!canonicalName) { errors.push('Icon "' + iconName + '" was not found in the Icon Library.'); return; }
                    if (entries.some(entry => normalizeLibraryIconName(entry.name) === key)) { errors.push('Icon "' + canonicalName + '" appears more than once.'); return; }
                    if (!data || typeof data !== "object" || Array.isArray(data)) { errors.push('Metadata for "' + canonicalName + '" must be an object.'); return; }
                    const entry = { name: canonicalName };
                    Object.entries(data).forEach(([field, value]) => {
                        if (!allowedFields.has(field)) { errors.push('Unknown field "' + field + '" in "' + canonicalName + '".'); return; }
                        if (listFields.includes(field)) {
                            if (!Array.isArray(value) || value.some(item => typeof item !== "string")) { errors.push('"' + field + '" for "' + canonicalName + '" must be an array of strings.'); return; }
                            const cleaned = [...new Set(value.map(item => item.trim()).filter(Boolean))];
                            if (field === "categories") {
                                const canonicalCategories = [];
                                cleaned.forEach(category => {
                                    const canonical = knownCategories.get(category.toLowerCase());
                                    if (!canonical) errors.push('Category "' + category + '" does not exist. Create it in Category Manager first.');
                                    else if (!canonicalCategories.includes(canonical)) canonicalCategories.push(canonical);
                                });
                                if (canonicalCategories.length !== cleaned.length) return;
                                entry[field] = canonicalCategories;
                            } else entry[field] = cleaned;
                        } else if (field === "svg") {
                            // SVG is a visual reference only; never persist it or apply it to artwork.
                            if (typeof value !== "string") errors.push('"svg" for "' + canonicalName + '" must be a string.');
                        } else if (typeof value === "string") entry[field] = value.trim();
                        else errors.push('"' + field + '" for "' + canonicalName + '" must be a string.');
                    });
                    if (Object.keys(entry).length > 1) entries.push(entry);
                    else errors.push('No valid metadata fields were supplied for "' + canonicalName + '".');
                });
                if (!entries.length && !errors.length) errors.push("No icon metadata entries found.");
                return { entries, errors };
            } catch (jsonError) {
                // Keep compatibility with the older brace-based format.
            }
        }

        const pattern = /\{([^{}]*)\}/g;
        let cursor = 0, match;
        while ((match = pattern.exec(source)) !== null) {
            if (source.slice(cursor, match.index).trim()) errors.push("Text outside an entry. Use JSON or the legacy brace format.");
            cursor = pattern.lastIndex;
            const line = match[1].split(/\r?\n/).map(value => value.trim()).filter(Boolean).join(" ");
            const colon = line.indexOf(":");
            const dash = line.indexOf("-", colon + 1);
            if (colon <= 0 || dash <= colon + 1 || line.indexOf(":", colon + 1) !== -1) { errors.push("Invalid legacy entry. Expected: { icon-name : Category, Category - term, term }"); continue; }
            const iconName = line.slice(0, colon).trim();
            const rawCategories = line.slice(colon + 1, dash).split(",").map(x => x.trim()).filter(Boolean);
            const terms = line.slice(dash + 1).split(",").map(x => x.trim()).filter(Boolean);
            const canonicalName = knownIcons.get(normalizeLibraryIconName(iconName));
            if (!canonicalName) { errors.push('Icon "' + iconName + '" was not found in the Icon Library.'); continue; }
            if (!rawCategories.length || !terms.length) { errors.push('Legacy entry for "' + canonicalName + '" needs categories and search terms.'); continue; }
            const categories = [];
            rawCategories.forEach(category => {
                const canonical = knownCategories.get(category.toLowerCase());
                if (!canonical) errors.push('Category "' + category + '" does not exist. Create it in Category Manager first.');
                else if (!categories.includes(canonical)) categories.push(canonical);
            });
            if (categories.length !== rawCategories.length) continue;
            entries.push({ name: canonicalName, categories, searchTerms: [...new Set(terms)] });
        }
        if (source.slice(cursor).trim()) errors.push("Missing closing brace }. Check the legacy entry format.");
        if (!entries.length && !errors.length) errors.push("No entries found. Paste valid JSON or the legacy brace format.");
        return { entries, errors };
    }

    function openIconLibraryMetadataEditor() {
        if (!iconLibraryMetadataModal) {
            const overlay = document.createElement("div");
            overlay.className = "icon-library-metadata-overlay";
            overlay.innerHTML = '<section class="icon-library-metadata-modal" role="dialog" aria-modal="true" aria-labelledby="icon-library-metadata-title">' +
                '<header><div><h3 id="icon-library-metadata-title">Provide metadata</h3><p>Supply detailed icon information in bulk. You can provide any fields you have.</p></div><button type="button" class="icon-library-metadata-close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12" /></svg></button></header>' +
                '<div class="icon-library-metadata-format"><strong>JSON format</strong><code>{ "icon-name": { "categories": [], "description": "", "meaning": "", "tags": [], "aliases": [], "searchTerms": [], "useCases": [], "relatedConcepts": [], "svg": "..." } }</code><span class="icon-library-metadata-scope"></span><span>SVG is visual reference only and never changes the saved drawing. Merge updates supplied fields and keeps omitted fields. Replace clears existing provided metadata for each listed icon before applying the supplied fields. Unlisted icons are never changed. List fields must be arrays of strings. The older brace format is still supported.</span></div>' +
                '<textarea class="icon-library-metadata-input" spellcheck="false" aria-label="Bulk icon metadata" placeholder="{&#10;  &quot;settings&quot;: {&#10;    &quot;categories&quot;: [&quot;Tools&quot;, &quot;Productivity&quot;],&#10;    &quot;description&quot;: &quot;A gear icon for app settings.&quot;,&#10;    &quot;meaning&quot;: &quot;Configuration and preferences.&quot;,&#10;    &quot;tags&quot;: [&quot;gear&quot;, &quot;cog&quot;],&#10;    &quot;aliases&quot;: [&quot;cog&quot;, &quot;gear&quot;],&#10;    &quot;searchTerms&quot;: [&quot;preferences&quot;, &quot;configuration&quot;],&#10;    &quot;useCases&quot;: [&quot;Application settings&quot;],&#10;    &quot;relatedConcepts&quot;: [&quot;sliders&quot;, &quot;wrench&quot;]&#10;  }&#10;}"></textarea>' +
                '<div class="icon-library-metadata-feedback" aria-live="polite"></div><footer><button type="button" class="btn btn-secondary icon-library-metadata-cancel">Cancel</button><button type="button" class="btn btn-primary icon-library-metadata-save">Apply metadata</button></footer></section>';
            document.body.appendChild(overlay);
            const close = () => overlay.classList.remove("open");
            overlay.querySelector(".icon-library-metadata-close").addEventListener("click", close);
            overlay.querySelector(".icon-library-metadata-cancel").addEventListener("click", close);
            overlay.addEventListener("click", event => { if (event.target === overlay) close(); });

            const applyMetadata = mode => {
                const feedback = overlay.querySelector(".icon-library-metadata-feedback");
                const parsed = parseIconLibraryUserMetadata(overlay.querySelector(".icon-library-metadata-input").value);
                if (!parsed.entries.length) {
                    feedback.className = "icon-library-metadata-feedback error";
                    feedback.textContent = "No valid entries were applied. " + parsed.errors.join(" ");
                    return;
                }

                const isAdmin = !!window.IconMakerSupabase?.isOfficialPublisher?.();
                const isPrivate = iconLibrarySavedOnly;
                if (mode === "replace" && !isPrivate && !isAdmin) {
                    feedback.className = "icon-library-metadata-feedback error";
                    feedback.textContent = "Replace is available for Official Icons only to Admins.";
                    return;
                }

                const privateNames = getIconLibraryProjectNames("private");
                const officialNames = getIconLibraryProjectNames("official");
                const privateMetadata = getIconLibraryUserMetadata("private");
                const officialMetadata = getIconLibraryUserMetadata("official");
                const applyEntry = (target, entry, replace) => {
                    const key = normalizeLibraryIconName(entry.name);
                    target[key] = { ...(replace ? {} : (target[key] || {})), ...entry, name: entry.name };
                };

                const appliedEntries = [];
                const skippedEntries = [];
                parsed.entries.forEach(entry => {
                    const key = normalizeLibraryIconName(entry.name);
                    if (isPrivate) {
                        if (privateNames.has(key)) {
                            applyEntry(privateMetadata, entry, mode === "replace");
                            appliedEntries.push({ name: entry.name, destination: "Private Icons" });
                        } else {
                            skippedEntries.push({ name: entry.name, reason: "This icon is not in Private Icons." });
                        }
                        return;
                    }

                    // Official mode: Merge updates matching Official and Private metadata.
                    // Replace is Admin-only and touches matching Official metadata only.
                    if (mode === "replace") {
                        if (isAdmin && officialNames.has(key)) {
                            applyEntry(officialMetadata, entry, true);
                            appliedEntries.push({ name: entry.name, destination: "Official Icons" });
                        } else {
                            skippedEntries.push({
                                name: entry.name,
                                reason: isAdmin
                                    ? "This icon is not in Official Icons."
                                    : "Replace is restricted to Admins in Official Icons mode."
                            });
                        }
                        return;
                    }

                    const destinations = [];
                    if (officialNames.has(key)) {
                        applyEntry(officialMetadata, entry, false);
                        destinations.push("Official Icons");
                    }
                    if (privateNames.has(key)) {
                        applyEntry(privateMetadata, entry, false);
                        destinations.push("Private Icons");
                    }
                    if (destinations.length) {
                        appliedEntries.push({ name: entry.name, destination: destinations.join(" and ") });
                    } else {
                        skippedEntries.push({ name: entry.name, reason: "This icon is not in the selected library." });
                    }
                });

                try {
                    if (appliedEntries.length) {
                        // Keep the existing storage keys for compatibility, but treat
                        // their updates as one best-effort transaction. If a later write
                        // fails, restore every key that was already changed.
                        const storageChanges = [{
                            key: ICON_LIBRARY_USER_METADATA_KEY,
                            value: JSON.stringify(privateMetadata)
                        }];
                        if (!isPrivate) {
                            storageChanges.push({
                                key: ICON_LIBRARY_OFFICIAL_METADATA_KEY,
                                value: JSON.stringify(officialMetadata)
                            });
                        }

                        const previousValues = new Map(
                            storageChanges.map(change => [change.key, localStorage.getItem(change.key)])
                        );
                        const writtenKeys = [];
                        let rollbackFailed = false;

                        try {
                            storageChanges.forEach(change => {
                                localStorage.setItem(change.key, change.value);
                                writtenKeys.push(change.key);
                                if (localStorage.getItem(change.key) !== change.value) {
                                    throw new Error("Saved metadata could not be verified.");
                                }
                            });
                        } catch (storageError) {
                            for (const key of writtenKeys.reverse()) {
                                try {
                                    const previousValue = previousValues.get(key);
                                    if (previousValue === null) localStorage.removeItem(key);
                                    else localStorage.setItem(key, previousValue);
                                    if (localStorage.getItem(key) !== previousValue) {
                                        rollbackFailed = true;
                                    }
                                } catch (_) {
                                    rollbackFailed = true;
                                }
                            }

                            feedback.className = "icon-library-metadata-feedback error";
                            feedback.textContent = rollbackFailed
                                ? "Metadata saving failed, and the browser could not fully restore the previous data. Please avoid closing this page and contact support before trying another import."
                                : "Metadata could not be saved. The previous metadata was restored, so no import changes were kept. Check available browser storage and try again.";
                            return;
                        }

                        invalidateIconLibraryIndex();
                        renderIconLibrary();
                        renderHomeProjects();
                    }

                    const actionName = mode === "replace" ? "Replace" : "Merge";
                    const reportLines = [
                        "Import finished using " + actionName + ".",
                        "Updated: " + appliedEntries.length + " icon(s).",
                        "Skipped: " + skippedEntries.length + " icon(s).",
                        "Input issues: " + parsed.errors.length + "."
                    ];
                    if (appliedEntries.length) {
                        reportLines.push("", "UPDATED");
                        appliedEntries.forEach(item => reportLines.push(
                            "• " + item.name + " — " + item.destination
                        ));
                    }
                    if (skippedEntries.length) {
                        reportLines.push("", "SKIPPED");
                        skippedEntries.forEach(item => reportLines.push(
                            "• " + item.name + " — " + item.reason
                        ));
                    }
                    if (parsed.errors.length) {
                        reportLines.push("", "INPUT ISSUES");
                        parsed.errors.forEach(issue => reportLines.push("• " + issue));
                    }

                    feedback.className = "icon-library-metadata-feedback " +
                        (skippedEntries.length || parsed.errors.length ? "error" : "success");
                    feedback.textContent = reportLines.join("\n");
                } catch (error) {
                    feedback.className = "icon-library-metadata-feedback error";
                    feedback.textContent = "Could not save metadata in this browser. Check available storage and try again.";
                }
            };

            overlay.querySelector(".icon-library-metadata-save").addEventListener("click", () => {
                const isAdmin = !!window.IconMakerSupabase?.isOfficialPublisher?.();
                const isPrivate = iconLibrarySavedOnly;
                const choice = document.createElement("div");
                choice.className = "app-dialog-overlay icon-library-metadata-choice";
                choice.innerHTML = '<section class="app-dialog" role="dialog" aria-modal="true" aria-labelledby="metadata-choice-title">' +
                    '<div class="app-dialog-header"><h3 id="metadata-choice-title">Choose metadata action</h3></div>' +
                    '<p>' + (isPrivate
                        ? 'Choose how to apply metadata to matching Private icons.'
                        : isAdmin
                            ? 'Merge updates matching Official and Private metadata. Replace affects matching Official metadata only.'
                            : 'Merge updates matching Official metadata and matching Private metadata. Replace is available only in Private Icons mode.') +
                    '</p><div class="app-dialog-actions"><button type="button" class="btn btn-secondary metadata-choice-cancel">Cancel</button>' +
                    (isPrivate || isAdmin ? '<button type="button" class="btn btn-secondary metadata-choice-replace">Replace</button>' : '') +
                    '<button type="button" class="btn btn-primary metadata-choice-merge">Merge</button></div></section>';
                document.body.appendChild(choice);
                const dismiss = () => choice.remove();
                choice.querySelector(".metadata-choice-cancel").addEventListener("click", dismiss);
                choice.addEventListener("click", event => { if (event.target === choice) dismiss(); });
                choice.querySelector(".metadata-choice-merge").addEventListener("click", () => { dismiss(); applyMetadata("merge"); });
                choice.querySelector(".metadata-choice-replace")?.addEventListener("click", () => { dismiss(); applyMetadata("replace"); });
            });
            iconLibraryMetadataModal = overlay;
        }
        const isAdmin = !!window.IconMakerSupabase?.isOfficialPublisher?.();
        const scope = iconLibraryMetadataModal.querySelector(".icon-library-metadata-scope");
        if (scope) {
            scope.textContent = iconLibrarySavedOnly
                ? "Private Icons selected: Merge and Replace update only matching Private icons. Official metadata is never changed."
                : isAdmin
                    ? "Official Icons selected (Admin): Merge updates matching Official and Private icons. Replace updates matching Official icons only."
                    : "Official Icons selected: Merge updates matching Official and Private icons. Replace is unavailable to non-admin users.";
        }
        iconLibraryMetadataModal.classList.add("open");
        iconLibraryMetadataModal.querySelector(".icon-library-metadata-input").focus();
    }

    function getIconLibraryCategorySource(iconName, projectMap, providedMetadata = null) {
        const key = normalizeLibraryIconName(iconName);
        const metadata = providedMetadata || getIconLibraryUserMetadata();
        const provided = metadata[key];
        if (provided && Object.keys(provided).some(field => field !== "name")) return "provided";
        const project = projectMap.get(key);
        if (project && (
            (Array.isArray(project.manualCategories) && project.manualCategories.length) ||
            (project.categorySource === "manual" && (
                (Array.isArray(project.categories) && project.categories.length) || project.category
            ))
        )) return "manual";
        return "automatic";
    }

    function getIconLibraryCategories(iconName, record, projectMap, providedMetadata = null) {
        const metadata = providedMetadata || getIconLibraryUserMetadata();
        const provided = metadata[normalizeLibraryIconName(iconName)];
        if (provided?.categories?.length) return migrateCategoryList(provided.categories);

        const project = projectMap.get(normalizeLibraryIconName(iconName));
        if (project) {
            const cleanCategories = value => normalizeCategoryList(value);

            // Manual assignments always win, including legacy projects whose manual
            // selections were stored in the older categories/category fields.
            const manual = cleanCategories(project.manualCategories);
            if (manual.length) return manual;

            if (project.categorySource === "manual") {
                const legacyManual = cleanCategories(project.categories);
                if (legacyManual.length) return legacyManual;
                const legacyPrimary = cleanCategories(project.category);
                if (legacyPrimary.length) return legacyPrimary;
            }

            // Prefer generated categories when there is no manual assignment.
            const automatic = cleanCategories(project.autoCategories);
            if (automatic.length) return automatic;

            // Older Gallery projects often stored their selected categories only
            // in categories/category. Read them before falling back to name rules.
            const savedCategories = cleanCategories(project.categories);
            if (savedCategories.length) return savedCategories;
            const savedPrimary = cleanCategories(project.category);
            if (savedPrimary.length) return savedPrimary;

            const detected = getProjectCategories(project);
            return detected.length ? detected : ["Uncategorized"];
        }

        // Library-supplied categories are intentionally ignored. New icons use
        // Icon Maker Pro's own name-based classifier until manually categorized.
        return normalizeCategoryList(detectIconCategories(iconName));
    }

    function createIconLibraryChipGroup(parent, label, values, emptyText) {
        const section = document.createElement("section");
        section.className = "icon-library-meta-section";
        const heading = document.createElement("h4");
        heading.textContent = label;
        section.appendChild(heading);

        const list = document.createElement("div");
        list.className = "icon-library-meta-chips";
        const items = [...new Set((values || []).map(value => String(value).trim()).filter(Boolean))];
        if (!items.length) {
            const empty = document.createElement("span");
            empty.className = "icon-library-meta-empty";
            empty.textContent = emptyText || "No information available";
            list.appendChild(empty);
        } else {
            items.forEach(value => {
                const chip = document.createElement("span");
                chip.className = "icon-library-meta-chip";
                chip.textContent = value;
                list.appendChild(chip);
            });
        }
        section.appendChild(list);
        parent.appendChild(section);
    }

    function renderIconLibraryDetails(iconName, record, projectMap, providedMetadata = null) {
        if (!iconLibraryDetails) return;
        iconLibraryDetails.replaceChildren();

        const project = projectMap.get(normalizeLibraryIconName(iconName));
        const metadata = providedMetadata || getIconLibraryUserMetadata();
        const categories = getIconLibraryCategories(iconName, record, projectMap, metadata);
        const sourceMeta = record?.lucide || {};
        const ai = record?.ai || {};
        const provided = metadata[normalizeLibraryIconName(iconName)] || {};

        const top = document.createElement("div");
        top.className = "icon-library-detail-top";
        const preview = document.createElement("div");
        preview.className = "icon-library-detail-preview";
        if (project?.thumbnail) {
            preview.innerHTML = sanitizeSVGPreview(project.thumbnail) || "";
            const svg = preview.querySelector("svg");
            if (svg) {
                svg.removeAttribute("width");
                svg.removeAttribute("height");
                svg.setAttribute("viewBox", svg.getAttribute("viewBox") || "0 0 24 24");
                svg.style.width = "58px";
                svg.style.height = "58px";
                svg.style.maxWidth = "100%";
                svg.style.maxHeight = "100%";
            }
        } else {
            const symbol = document.createElement("span");
            symbol.textContent = "✦";
            preview.appendChild(symbol);
        }

        const titleGroup = document.createElement("div");
        titleGroup.className = "icon-library-detail-title";
        const title = document.createElement("h3");
        title.textContent = iconName;
        const subtitle = document.createElement("p");
        subtitle.textContent = project
            ? (iconLibrarySavedOnly ? "Private Gallery icon" : "Official Gallery icon")
            : (iconLibrarySavedOnly ? "Private Gallery" : "Official Gallery");
        const source = getIconLibraryCategorySource(iconName, projectMap, metadata);
        const sourceBadge = document.createElement("span");
        sourceBadge.className = `icon-library-source-badge is-${source}`;
        sourceBadge.textContent = source === "provided" ? "Provided" : source === "manual" ? "Manual" : "Automatic";
        sourceBadge.title = source === "provided"
            ? "Metadata supplied by you"
            : source === "manual" ? "Categories assigned manually in the editor"
            : "Categories detected by the keyword classifier";
        titleGroup.append(title, subtitle, sourceBadge);
        top.append(preview, titleGroup);
        iconLibraryDetails.appendChild(top);

        createIconLibraryChipGroup(iconLibraryDetails, "Current categories", categories,
            "Uncategorised — no category assigned yet");
        createIconLibraryChipGroup(iconLibraryDetails, "Source categories", sourceMeta.categories,
            "No source categories supplied");
        createIconLibraryChipGroup(iconLibraryDetails, "Description",
            provided.description || ai.description || project?.description ? [provided.description || ai.description || project.description] : [],
            "No description available");
        createIconLibraryChipGroup(iconLibraryDetails, "Meaning",
            provided.meaning ? [provided.meaning] : [], "No meaning supplied");
        createIconLibraryChipGroup(iconLibraryDetails, "Tags",
            [...(provided.tags || []), ...(sourceMeta.tags || [])], "No tags supplied");
        createIconLibraryChipGroup(iconLibraryDetails, "Aliases",
            [...(provided.aliases || []), ...(sourceMeta.aliases || [])], "No aliases supplied");
        createIconLibraryChipGroup(iconLibraryDetails, "Provided search terms", provided.searchTerms,
            "No custom search terms supplied");
        createIconLibraryChipGroup(iconLibraryDetails, "Use cases", provided.useCases,
            "No use cases supplied");
        createIconLibraryChipGroup(iconLibraryDetails, "Related concepts", provided.relatedConcepts,
            "No related concepts supplied");
        // Keep Library details identical to the Gallery drawer: use the shared
        // search-term builder so saved, enriched, provided, and category terms
        // are combined and deduplicated in exactly the same way.
        const finalSearchTerms = getProjectSearchTerms(project || { name: iconName });
        createIconLibraryChipGroup(iconLibraryDetails, "Search terms", finalSearchTerms,
            "No search terms available");
    }

    let iconLibraryRenderVersion = 0;
    let iconLibraryRenderFrame = 0;
    let iconLibrarySearchTimer = 0;
    let iconLibraryIndexCache = null;
    let iconLibraryCurrentFiltered = [];
    let iconLibraryCurrentProjectMap = null;
    let iconLibraryCurrentProvidedMetadata = null;

    // Keep one reusable in-memory index for the current app session. This avoids
    // rebuilding thousands of search strings when switching Saved / All or typing.
    // It is never written to localStorage and is discarded when the page closes.
    function invalidateIconLibraryIndex() {
        iconLibraryIndexCache = null;
    }

    function getIconLibraryIndex() {
        if (iconLibraryIndexCache) return iconLibraryIndexCache;

        const providedMetadata = getIconLibraryUserMetadata();
        const entries = getIconLibraryEntries();
        const projectMap = getIconLibraryProjectMap();
        const savedNames = getIconLibrarySavedNames();
        const items = entries.map(([name, record]) => {
            const key = normalizeLibraryIconName(name);
            const project = projectMap.get(key);
            const categories = getIconLibraryCategories(name, record, projectMap, providedMetadata);
            const source = getIconLibraryCategorySource(name, projectMap, providedMetadata);
            const sourceMeta = record?.lucide || {};
            const ai = record?.ai || {};
            const projectData = project?.data && typeof project.data === "object" ? project.data : {};
            const provided = providedMetadata[key] || {};
            const searchable = [
                name, ai.description, project?.description, project?.keywords,
                project?.searchTerms, projectData.description, projectData.keywords,
                sourceMeta.tags, sourceMeta.aliases, sourceMeta.categories,
                ai.searchTerms, provided.description, provided.meaning,
                provided.tags, provided.aliases, provided.searchTerms,
                provided.useCases, provided.relatedConcepts, categories
            ].flat(Infinity).filter(Boolean).join(" ").toLowerCase();

            return { name, record, project, categories, source, searchable, key };
        });

        iconLibraryIndexCache = {
            entries, projectMap, savedNames, providedMetadata, items
        };
        return iconLibraryIndexCache;
    }

    function renderIconLibrary() {
        if (!iconLibraryResultsList) return;

        const renderVersion = ++iconLibraryRenderVersion;
        if (iconLibraryRenderFrame) {
            window.cancelAnimationFrame(iconLibraryRenderFrame);
            iconLibraryRenderFrame = 0;
        }

        const index = getIconLibraryIndex();
        const { entries, projectMap, savedNames, providedMetadata } = index;
        const allCategories = [...new Set(index.items
            .flatMap(item => item.categories || [])
            .filter(category => category && category !== "Uncategorized"))]
            .sort((a, b) => a.localeCompare(b));

        if (iconLibraryCategoryFilter) {
            const previous = iconLibraryCategoryFilter.value || "all";
            iconLibraryCategoryFilter.replaceChildren();
            const allOption = document.createElement("option");
            allOption.value = "all";
            allOption.textContent = "All categories";
            iconLibraryCategoryFilter.appendChild(allOption);

            const uncategorizedOption = document.createElement("option");
            uncategorizedOption.value = "__uncategorized__";
            uncategorizedOption.textContent = "Uncategorised";
            iconLibraryCategoryFilter.appendChild(uncategorizedOption);

            allCategories.forEach(category => {
                const option = document.createElement("option");
                option.value = category;
                option.textContent = category;
                iconLibraryCategoryFilter.appendChild(option);
            });

            if ([...iconLibraryCategoryFilter.options].some(option => option.value === previous)) {
                iconLibraryCategoryFilter.value = previous;
            }
        }

        if (iconLibrarySourceFilter) {
            const previousSource = iconLibrarySourceFilter.value || "all";
            iconLibrarySourceFilter.replaceChildren();
            [["all", "All sources"], ["provided", "Provided"], ["manual", "Manual"], ["automatic", "Automatic"]]
                .forEach(([value, label]) => {
                    const option = document.createElement("option");
                    option.value = value;
                    option.textContent = label;
                    iconLibrarySourceFilter.appendChild(option);
                });
            if ([...iconLibrarySourceFilter.options].some(option => option.value === previousSource)) {
                iconLibrarySourceFilter.value = previousSource;
            }
        }

        // Keep the custom menus in sync with dynamically rebuilt filter options.
        iconLibraryCategoryDropdown?.refresh();
        iconLibrarySourceDropdown?.refresh();

        const query = String(iconLibrarySearchInput?.value || "").trim().toLowerCase();
        const words = query.split(/\s+/).filter(Boolean);
        const categoryFilter = iconLibraryCategoryFilter?.value || "all";
        const sourceFilter = iconLibrarySourceFilter?.value || "all";
        if (iconLibraryCopyCategoryMetadataButton) {
            iconLibraryCopyCategoryMetadataButton.hidden = false;
            iconLibraryCopyCategoryMetadataButton.disabled = false;
            iconLibraryCopyCategoryMetadataButton.title = categoryFilter === "all"
                ? "Copy metadata for all icons matching the current Library filters as JSON."
                : categoryFilter === "__uncategorized__"
                    ? "Copy metadata for all uncategorized icons matching the current Library filters as JSON."
                    : "Copy all icon metadata assigned to " + categoryFilter + " as JSON.";
        }

        // Filtering now uses the cached per-icon search document. Typing only
        // checks strings; it does not rebuild metadata, categories, or project maps.
        const filtered = [];
        for (const item of index.items) {
            if (iconLibrarySavedOnly && !savedNames.has(item.key)) continue;
            if (sourceFilter !== "all" && item.source !== sourceFilter) continue;
            if (categoryFilter === "__uncategorized__" && !item.categories.includes("Uncategorized")) continue;
            if (categoryFilter !== "all" && categoryFilter !== "__uncategorized__" &&
                !item.categories.includes(categoryFilter)) continue;
            if (words.length && !words.every(word => item.searchable.includes(word))) continue;
            filtered.push(item);
        }

        if (iconLibraryCount) iconLibraryCount.textContent = String(entries.length);
        if (iconLibraryResultsCount) {
            iconLibraryResultsCount.textContent = `${filtered.length.toLocaleString()} results`;
        }

        iconLibraryCurrentFiltered = filtered;
        iconLibraryCurrentProjectMap = projectMap;
        iconLibraryCurrentProvidedMetadata = providedMetadata;

        iconLibraryResultsList.replaceChildren();
        if (!filtered.length) {
            const empty = document.createElement("p");
            empty.className = "icon-library-empty";
            empty.textContent = entries.length
                ? "No icons match these filters. Try another search or category."
                : (iconLibrarySavedOnly
                    ? "Your Private Gallery is empty. Finish an icon in the editor to see it here."
                    : "Your Official Gallery is empty. Published icons will appear here.");
            iconLibraryResultsList.appendChild(empty);
            selectedIconLibraryName = "";
            if (iconLibraryDetails) {
                iconLibraryDetails.innerHTML = '<div class="icon-library-detail-empty"><span class="icon-library-detail-empty-symbol">⌕</span><strong>No icon selected</strong><p>Try another search or category.</p></div>';
            }
            if (iconLibraryCopyNamesButton) iconLibraryCopyNamesButton.disabled = true;
            return;
        }

        if (!filtered.some(item => item.name === selectedIconLibraryName)) {
            selectedIconLibraryName = filtered[0].name;
        }

        const selectedItem = filtered.find(item => item.name === selectedIconLibraryName) || filtered[0];
        renderIconLibraryDetails(selectedItem.name, selectedItem.record, projectMap, providedMetadata);
        if (iconLibraryCopyNamesButton) iconLibraryCopyNamesButton.disabled = false;

        // Append in small animation-frame batches. This keeps the interface responsive
        // while still rendering the complete result set (there is no result cap).
        let nextIndex = 0;
        const batchSize = 120;
        const appendNextBatch = () => {
            if (renderVersion !== iconLibraryRenderVersion) return;
            const fragment = document.createDocumentFragment();
            const batchEnd = Math.min(nextIndex + batchSize, filtered.length);

            for (; nextIndex < batchEnd; nextIndex++) {
                const itemData = filtered[nextIndex];
                const item = document.createElement("button");
                item.type = "button";
                item.className = "icon-library-result" +
                    (itemData.name === selectedIconLibraryName ? " active" : "");
                item.dataset.iconName = itemData.name;
                item.setAttribute("aria-pressed", String(itemData.name === selectedIconLibraryName));

                const nameLabel = document.createElement("span");
                nameLabel.className = "icon-library-result-name";
                nameLabel.textContent = itemData.name;

                const categoryLabel = document.createElement("span");
                categoryLabel.className = "icon-library-result-category";
                categoryLabel.textContent = itemData.categories.includes("Uncategorized")
                    ? "Uncategorised"
                    : itemData.categories.join(" · ");

                const sourceBadge = document.createElement("span");
                sourceBadge.className = `icon-library-source-badge is-${itemData.source}`;
                sourceBadge.textContent = itemData.source === "provided"
                    ? "Provided" : itemData.source === "manual" ? "Manual" : "Automatic";

                item.append(nameLabel, categoryLabel, sourceBadge);
                fragment.appendChild(item);
            }

            iconLibraryResultsList.appendChild(fragment);
            updateIconLibraryMultiSelectionUI();
            if (nextIndex < filtered.length) {
                iconLibraryRenderFrame = window.requestAnimationFrame(appendNextBatch);
            } else {
                iconLibraryRenderFrame = 0;
            }
        };

        appendNextBatch();
    }


    // Multi-selection is independent from the single active details row.
    const selectedIconLibraryNames = new Set();
    const iconLibraryMultiToolbar = document.getElementById("icon-library-multi-toolbar");
    const iconLibrarySelectionCount = document.getElementById("icon-library-selection-count");
    const multiExportModal = document.getElementById("multi-export-modal");
    const multiExportConfirmButton = document.getElementById("multi-export-confirm");
    let multiExportFormat = "svg";
    let multiExportMethod = "zip";
    let multiExportColor = "original";

    function updateIconLibraryMultiSelectionUI() {
        const count = selectedIconLibraryNames.size;
        const libraryVisible = document.getElementById("home-view-icon-library")?.style.display !== "none";
        const galleryVisible = document.getElementById("home-view-gallery")?.style.display !== "none";
        if (iconLibraryMultiToolbar) iconLibraryMultiToolbar.hidden = count === 0 || !libraryVisible;
        const galleryToolbar = document.getElementById("gallery-multi-toolbar");
        if (galleryToolbar) galleryToolbar.hidden = count === 0 || !galleryVisible;
        [iconLibrarySelectionCount, document.getElementById("gallery-selection-count")].forEach(label => {
            if (label) label.textContent = count.toLocaleString() + (count === 1 ? " icon selected" : " icons selected");
        });
        const canDeleteSelection = count > 0 && [...selectedIconLibraryNames].every(key => {
            const project = getMultiSelectedProject(key);
            if (!project) return false;
            const space = project._gallerySpace ||
                (key.startsWith("library:") ? (iconLibrarySavedOnly ? "private" : "official") : activeGallerySpace);
            return space !== "official" || isCurrentUserOfficialPublisher();
        });
        [document.getElementById("icon-library-multi-delete"), document.getElementById("gallery-multi-delete")]
            .forEach(button => { if (button) button.hidden = count === 0 || !canDeleteSelection; });
        iconLibraryResultsList?.querySelectorAll(".icon-library-result").forEach(row => {
            const selected = selectedIconLibraryNames.has("library:" + row.dataset.iconName);
            row.classList.toggle("multi-selected", selected);
            row.setAttribute("aria-selected", String(selected));
        });
        homeProjectGrid?.querySelectorAll(".home-project-card").forEach(card => {
            const selected = selectedIconLibraryNames.has("project:" + card.dataset.projectId);
            card.classList.toggle("multi-selected", selected);
            card.setAttribute("aria-selected", String(selected));
        });
    }
    function getMultiSelectedProject(selectionKey) {
        if (!selectionKey) return null;
        const isProject = selectionKey.startsWith("project:");
        const value = selectionKey.slice(selectionKey.indexOf(":") + 1);
        if (isProject) {
            return getAllGalleryProjects().find(project => String(project.id) === value) ||
                projectManager.projects.find(project => String(project.id) === value) ||
                OFFICIAL_GALLERY_PROJECTS.find(project => String(project.id) === value) || null;
        }
        return getIconLibraryProjectMap().get(normalizeLibraryIconName(value)) || null;
    }

    async function deleteSelectedIcons() {
        const selectionKeys = [...selectedIconLibraryNames];
        if (!selectionKeys.length) return;
        const selected = selectionKeys.map(key => ({ key, project: getMultiSelectedProject(key) }));
        if (selected.some(item => !item.project)) {
            showToast("One or more selected icons are no longer available. Refresh the selection and try again.", "error");
            return;
        }
        const officialItems = selected.filter(({ project, key }) =>
            (project._gallerySpace || (key.startsWith("library:") ? (iconLibrarySavedOnly ? "private" : "official") : activeGallerySpace)) === "official"
        );
        if (officialItems.length && !isCurrentUserOfficialPublisher()) {
            showToast("Only an authorized Official Publisher can delete Official icons.", "error");
            return;
        }
        const privateItems = selected.filter(item => !officialItems.includes(item));
        const officialCount = officialItems.length;
        const message = [
            "Permanently delete " + selected.length + (selected.length === 1 ? " selected icon?" : " selected icons?"),
            privateItems.length ? privateItems.length + " Private icon(s) will be removed from your library." : "",
            officialCount ? officialCount + " Official icon(s) will be removed from the shared library for every user." : "",
            "This action cannot be undone."
        ].filter(Boolean).join("\n\n");
        const decision = await showAppDialog({
            title: "Delete selected icons?",
            message,
            confirmText: "Delete " + selected.length + (selected.length === 1 ? " icon" : " icons"),
            danger: true
        });
        if (!decision.confirmed) return;

        const failed = [];
        let deletedPrivate = 0;
        let deletedOfficial = 0;
        for (const { project } of privateItems) {
            try {
                projectManager.projects = projectManager.projects.filter(item => String(item.id) !== String(project.id));
                const cloudDelete = window.IconMakerSupabase?.deletePrivateProject?.(project.id);
                cloudDelete?.catch?.(error => console.error("Private cloud delete failed:", error));
                deletedPrivate++;
            } catch (error) {
                failed.push(project.name || "Private icon");
            }
        }
        if (deletedPrivate) saveProjectManager();

        for (const { project } of officialItems) {
            try {
                if (!window.IconMakerSupabase?.deleteOfficialProject) {
                    throw new Error("Official Library deletion is unavailable.");
                }
                await window.IconMakerSupabase.deleteOfficialProject(project.id);
                OFFICIAL_GALLERY_PROJECTS = OFFICIAL_GALLERY_PROJECTS.filter(item =>
                    String(item.id) !== String(project.id)
                );
                deletedOfficial++;
            } catch (error) {
                console.error("Official Library delete failed:", error);
                failed.push(project.name || "Official icon");
            }
        }

        if (selectedHomeProject && selectionKeys.some(key =>
            key.startsWith("project:") && key.slice(8) === String(selectedHomeProject.id)
        )) closeProjectPreview();

        clearIconLibraryMultiSelection();
        renderHomeProjects();
        renderManagementTable();
        renderUnfinishedProjects();
        updateProjectCounters();

        const deletedCount = deletedPrivate + deletedOfficial;
        if (failed.length) {
            showToast("Deleted " + deletedCount + " icon(s); " + failed.length + " could not be deleted.", "error");
        } else {
            showToast("Deleted " + deletedCount + " selected icon(s).", "success");
        }
    }

    document.getElementById("icon-library-multi-delete")?.addEventListener("click", deleteSelectedIcons);
    document.getElementById("gallery-multi-delete")?.addEventListener("click", deleteSelectedIcons);

    function clearIconLibraryMultiSelection() {
        selectedIconLibraryNames.clear();
        updateIconLibraryMultiSelectionUI();
    }
    document.getElementById("icon-library-deselect")?.addEventListener("click", clearIconLibraryMultiSelection);
    document.getElementById("gallery-deselect")?.addEventListener("click", clearIconLibraryMultiSelection);
    // Ctrl-click multi-selection is shared by Icon Library results and Gallery cards.
    document.addEventListener("click", event => {
        if (!event.ctrlKey) return;
        const target = event.target instanceof Element ? event.target : event.target?.parentElement;
        if (!target) return;

        const row = target.closest(".icon-library-result");
        const card = target.closest(".home-project-card");
        let selectionKey = "";

        if (row && iconLibraryResultsList?.contains(row)) {
            const name = row.dataset.iconName;
            if (!name) return;
            selectionKey = "library:" + name;
            if (selectedIconLibraryNames.size === 0 && selectedIconLibraryName && selectedIconLibraryName !== name) {
                selectedIconLibraryNames.add("library:" + selectedIconLibraryName);
            }
        } else if (card && homeProjectGrid?.contains(card)) {
            const id = card.dataset.projectId;
            if (!id) return;
            selectionKey = "project:" + id;
            if (selectedIconLibraryNames.size === 0 && selectedHomeProject?.id && String(selectedHomeProject.id) !== String(id)) {
                selectedIconLibraryNames.add("project:" + selectedHomeProject.id);
            }
        } else {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
        if (selectedIconLibraryNames.has(selectionKey)) selectedIconLibraryNames.delete(selectionKey);
        else selectedIconLibraryNames.add(selectionKey);
        updateIconLibraryMultiSelectionUI();
    }, true);
    function updateMultiExportChoice(group, value) {
        document.querySelectorAll("[data-multi-" + group + "]").forEach(button => {
            const active = button.getAttribute("data-multi-" + group) === value;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }
    function updateMultiExportNote() {
        const note = document.getElementById("multi-export-note");
        if (note) note.textContent = multiExportMethod === "zip"
            ? "All selected " + multiExportFormat.toUpperCase() + " files will be placed in one ZIP archive."
            : "Each selected icon will download as its own ." + multiExportFormat + " file.";
    }
    document.querySelectorAll("[data-multi-format]").forEach(button => button.addEventListener("click", () => {
        multiExportFormat = button.dataset.multiFormat;
        updateMultiExportChoice("format", multiExportFormat);
        updateMultiExportNote();
    }));
    document.querySelectorAll("[data-multi-method]").forEach(button => button.addEventListener("click", () => {
        multiExportMethod = button.dataset.multiMethod;
        updateMultiExportChoice("method", multiExportMethod);
        updateMultiExportNote();
    }));
    document.querySelectorAll("[data-multi-color]").forEach(button => button.addEventListener("click", () => {
        multiExportColor = button.dataset.multiColor;
        updateMultiExportChoice("color", multiExportColor);
    }));
    function openMultiExportModal() {
        if (!selectedIconLibraryNames.size) {
            showToast("Select icons with Ctrl + click first.", "info");
            return;
        }
        updateMultiExportNote();
        multiExportModal?.classList.add("show");
        multiExportModal?.setAttribute("aria-hidden", "false");
    }
    function closeMultiExportModal() {
        multiExportModal?.classList.remove("show");
        multiExportModal?.setAttribute("aria-hidden", "true");
    }
    document.getElementById("icon-library-multi-export")?.addEventListener("click", openMultiExportModal);
    document.getElementById("gallery-multi-export")?.addEventListener("click", openMultiExportModal);
    document.getElementById("multi-export-cancel")?.addEventListener("click", closeMultiExportModal);
    multiExportModal?.addEventListener("click", event => {
        if (event.target === multiExportModal) closeMultiExportModal();
    });

    function safeMultiExportFilename(name) {
        return String(name || "icon").trim().replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "icon";
    }
    function applyMultiExportColor(svg, colorMode) {
        if (colorMode === "original") return svg;

        const color = colorMode === "white"
            ? "#FFFFFF"
            : colorMode === "black"
                ? "#000000"
                : document.body.getAttribute("data-accent") || "#ff0077";
        const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
        const root = parsed.documentElement;
        if (!root || root.localName !== "svg" || parsed.querySelector("parsererror")) {
            throw new Error("Could not apply the selected export color to an SVG.");
        }

        // Match Single Export: recolor strokes and any explicitly filled artwork,
        // while keeping transparent/no-fill regions untouched.
        root.setAttribute("color", color);
        [root, ...root.querySelectorAll("*")].forEach(element => {
            ["stroke", "fill"].forEach(attribute => {
                const value = element.getAttribute(attribute);
                if (value && value.trim().toLowerCase() !== "none") {
                    element.setAttribute(attribute, color);
                }
            });

            const inlineStyle = element.getAttribute("style");
            if (inlineStyle) {
                const recoloredStyle = inlineStyle.replace(
                    /(stroke|fill)\s*:\s*(?!none\b)[^;]+/gi,
                    match => match.replace(/:.*/, ": " + color)
                );
                element.setAttribute("style", recoloredStyle);
            }
        });

        return new XMLSerializer().serializeToString(root);
    }

    async function getMultiExportSVG(selectionKey) {
        const isProject = selectionKey.startsWith("project:");
        const value = selectionKey.slice(selectionKey.indexOf(":") + 1);
        const project = isProject
            ? projectManager.projects.find(item => String(item.id) === value)
            : getIconLibraryProjectMap().get(normalizeLibraryIconName(value));
        const name = project?.name || value;
        if (!project) throw new Error("This icon is no longer available in the selected collection: " + name + ".");
        const svg = sanitizeSVGPreview(String(project.thumbnail || "").trim());
        if (!svg) throw new Error("No safe saved SVG is available for " + name + ".");
        const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
        const root = parsed.documentElement;
        if (!root || root.localName !== "svg" || parsed.querySelector("parsererror")) throw new Error("Invalid SVG for " + name);
        root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        root.setAttribute("width", "256");
        root.setAttribute("height", "256");
        root.setAttribute("viewBox", root.getAttribute("viewBox") || "0 0 24 24");
        if (!root.hasAttribute("color")) root.setAttribute("color", "#000000");
        return new XMLSerializer().serializeToString(root);
    }
    async function multiExportSVGToPNG(svg, name) {
        const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
        try {
            const img = new Image();
            img.decoding = "async";
            img.src = url;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error("Could not render PNG for " + name));
            });
            const canvas = document.createElement("canvas");
            canvas.width = 512;
            canvas.height = 512;
            const ctx = canvas.getContext("2d");
            if (!ctx) throw new Error("PNG canvas is unavailable.");
            ctx.clearRect(0, 0, 512, 512);
            ctx.drawImage(img, 0, 0, 512, 512);
            const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
            if (!png) throw new Error("Could not create PNG for " + name);
            return new Uint8Array(await png.arrayBuffer());
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    function multiExportCRC32(bytes) {
        let crc = -1;
        for (let i = 0; i < bytes.length; i++) {
            crc ^= bytes[i];
            for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
        }
        return (crc ^ -1) >>> 0;
    }
    function createMultiExportZip(files) {
        const encoder = new TextEncoder();
        const localParts = [];
        const centralParts = [];
        let offset = 0;
        const w16 = (view, pos, value) => view.setUint16(pos, value, true);
        const w32 = (view, pos, value) => view.setUint32(pos, value, true);
        files.forEach(file => {
            const name = encoder.encode(file.name);
            const data = file.bytes || encoder.encode(file.content);
            const crc = multiExportCRC32(data);
            const local = new Uint8Array(30 + name.length);
            const lv = new DataView(local.buffer);
            w32(lv,0,0x04034b50); w16(lv,4,20); w16(lv,6,0x0800); w16(lv,8,0); w16(lv,10,0); w16(lv,12,0);
            w32(lv,14,crc); w32(lv,18,data.length); w32(lv,22,data.length); w16(lv,26,name.length); w16(lv,28,0);
            local.set(name,30);
            localParts.push(local,data);
            const central = new Uint8Array(46 + name.length);
            const cv = new DataView(central.buffer);
            w32(cv,0,0x02014b50); w16(cv,4,20); w16(cv,6,20); w16(cv,8,0x0800); w16(cv,10,0); w16(cv,12,0); w16(cv,14,0);
            w32(cv,16,crc); w32(cv,20,data.length); w32(cv,24,data.length); w16(cv,28,name.length); w16(cv,30,0); w16(cv,32,0);
            w16(cv,34,0); w16(cv,36,0); w32(cv,38,0); w32(cv,42,offset);
            central.set(name,46);
            centralParts.push(central);
            offset += local.length + data.length;
        });
        const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
        const end = new Uint8Array(22);
        const ev = new DataView(end.buffer);
        w32(ev,0,0x06054b50); w16(ev,4,0); w16(ev,6,0); w16(ev,8,files.length); w16(ev,10,files.length);
        w32(ev,12,centralSize); w32(ev,16,offset); w16(ev,20,0);
        return new Blob([...localParts,...centralParts,end], { type: "application/zip" });
    }
    function downloadMultiExportBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    multiExportConfirmButton?.addEventListener("click", async () => {
        const names = [...selectedIconLibraryNames];
        if (!names.length) {
            closeMultiExportModal();
            return;
        }
        multiExportConfirmButton.disabled = true;
        multiExportConfirmButton.textContent = "Preparing...";
        try {
            const files = [];
            for (const selectionKey of names) {
                const originalSvg = await getMultiExportSVG(selectionKey);
                const svg = applyGalleryStrokeStyleToSVG(
                    applyMultiExportColor(originalSvg, multiExportColor)
                );
                const value = selectionKey.slice(selectionKey.indexOf(":") + 1);
                const project = selectionKey.startsWith("project:")
                    ? projectManager.projects.find(item => String(item.id) === value)
                    : null;
                const filename = project?.name || value;
                if (multiExportFormat === "svg") {
                    files.push({ name: safeMultiExportFilename(filename) + ".svg", content: svg });
                } else {
                    files.push({ name: safeMultiExportFilename(filename) + ".png", bytes: await multiExportSVGToPNG(svg, filename) });
                }
            }
            if (multiExportMethod === "zip") {
                downloadMultiExportBlob(createMultiExportZip(files), "icon-maker-" + multiExportFormat + "-icons.zip");
            } else {
                for (const file of files) {
                    const blob = file.bytes
                        ? new Blob([file.bytes], { type: "image/png" })
                        : new Blob([file.content], { type: "image/svg+xml;charset=utf-8" });
                    downloadMultiExportBlob(blob, file.name);
                    await new Promise(resolve => window.setTimeout(resolve, 180));
                }
            }
            closeMultiExportModal();
            clearIconLibraryMultiSelection();
            showToast("Exported " + files.length.toLocaleString() + " " + multiExportFormat.toUpperCase() + " icons.", "success");
        } catch (error) {
            console.error("Multi-export failed:", error);
            showToast(error.message || "Multi-export failed. Please try again.", "error");
        } finally {
            multiExportConfirmButton.disabled = false;
            multiExportConfirmButton.textContent = "Export Icons";
        }
    });

    // One delegated click handler replaces thousands of per-row listeners.
    iconLibraryResultsList?.addEventListener("click", event => {
        const item = event.target.closest(".icon-library-result");
        if (!item || !iconLibraryResultsList.contains(item)) return;

        const name = item.dataset.iconName;
        if (!name || event.ctrlKey || name === selectedIconLibraryName) return;

        selectedIconLibraryName = name;
        iconLibraryResultsList.querySelector(".icon-library-result.active")?.classList.remove("active");
        item.classList.add("active");
        item.setAttribute("aria-pressed", "true");

        const selected = iconLibraryCurrentFiltered.find(entry => entry.name === name);
        if (selected && iconLibraryCurrentProjectMap) {
            renderIconLibraryDetails(
                selected.name,
                selected.record,
                iconLibraryCurrentProjectMap,
                iconLibraryCurrentProvidedMetadata
            );
        }
    });

    updateIconLibrarySavedToggle();
    iconLibraryProvideMetadataButton?.addEventListener("click", openIconLibraryMetadataEditor);
    iconLibrarySavedToggleButton?.addEventListener("click", () => {
        iconLibrarySavedOnly = !iconLibrarySavedOnly;
        if (iconLibrarySearchTimer) {
            window.clearTimeout(iconLibrarySearchTimer);
            iconLibrarySearchTimer = 0;
        }
        clearIconLibraryMultiSelection();
        selectedIconLibraryName = "";
        invalidateIconLibraryIndex();
        if (iconLibraryCategoryFilter) iconLibraryCategoryFilter.value = "all";
        if (iconLibrarySourceFilter) iconLibrarySourceFilter.value = "all";
        updateIconLibrarySavedToggle();
        renderIconLibrary();
    });
    iconLibrarySearchInput?.addEventListener("input", () => {
        // Both collections are user-owned project sets, so keep search responsive
        // and consistent regardless of the selected source.
        if (iconLibrarySearchTimer) {
            window.clearTimeout(iconLibrarySearchTimer);
            iconLibrarySearchTimer = 0;
        }
        renderIconLibrary();
    });
    iconLibraryCategoryFilter?.addEventListener("change", renderIconLibrary);
    iconLibrarySourceFilter?.addEventListener("change", renderIconLibrary);
    // Compact generated SVG by moving shared inherited styles to one group.
    // Geometry, path data, dimensions and individual shape attributes are preserved.
    function compactSVGForMetadata(svg) {
        const source = String(svg || "").trim();
        if (!source || typeof DOMParser === "undefined" || typeof XMLSerializer === "undefined") {
            return source.replace(/>\s+</g, "><").trim();
        }

        try {
            const documentNode = new DOMParser().parseFromString(source, "image/svg+xml");
            const root = documentNode.documentElement;
            if (!root || root.localName !== "svg" || documentNode.querySelector("parsererror")) {
                return source.replace(/>\s+</g, "><").trim();
            }

            const elements = Array.from(root.children);
            const inheritedAttributes = [
                "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
                "fill", "fill-rule"
            ];

            // Only hoist an attribute when every direct artwork element has
            // exactly the same value. SVG inheritance keeps the appearance identical.
            const shared = {};
            if (elements.length > 1) {
                inheritedAttributes.forEach(attribute => {
                    const values = elements.map(element => element.getAttribute(attribute));
                    if (values[0] !== null && values.every(value => value === values[0])) {
                        shared[attribute] = values[0];
                    }
                });
            }

            if (Object.keys(shared).length) {
                const group = documentNode.createElementNS(root.namespaceURI, "g");
                Object.entries(shared).forEach(([attribute, value]) => {
                    group.setAttribute(attribute, value);
                });

                elements.forEach(element => {
                    Object.keys(shared).forEach(attribute => element.removeAttribute(attribute));
                    group.appendChild(element);
                });
                root.appendChild(group);
            }

            const serialized = new XMLSerializer().serializeToString(root);
            return serialized
                .replace(/>\s+</g, "><")
                .replace(/\bd="([^"]*)"/g, (_, pathData) =>
                    'd="' + pathData.trim().replace(/\s+/g, " ") + '"'
                )
                .trim();
        } catch (error) {
            // Metadata export must still work if a browser cannot parse an SVG.
            return source.replace(/>\s+</g, "><").trim();
        }
    }

    const ICON_METADATA_COPY_PROGRESS_KEY = "iconMakerMetadataCopyProgressV1";

    function readIconMetadataCopyProgress() {
        try {
            const saved = JSON.parse(localStorage.getItem(ICON_METADATA_COPY_PROGRESS_KEY) || "{}");
            return {
                copiedNames: new Set(Array.isArray(saved.copiedNames) ? saved.copiedNames : []),
                cycleNames: Array.isArray(saved.cycleNames) ? saved.cycleNames : []
            };
        } catch (error) {
            return { copiedNames: new Set(), cycleNames: [] };
        }
    }

    function saveIconMetadataCopyProgress(progress) {
        try {
            localStorage.setItem(ICON_METADATA_COPY_PROGRESS_KEY, JSON.stringify({
                copiedNames: [...progress.copiedNames],
                cycleNames: progress.cycleNames
            }));
        } catch (error) { }
    }

    iconLibraryCopyCategoryMetadataButton?.addEventListener("click", async () => {
        const items = Array.isArray(iconLibraryCurrentFiltered) ? iconLibraryCurrentFiltered : [];
        const output = items.map(item => {
            const sourceMeta = item.record?.lucide || {};
            const ai = item.record?.ai || {};
            const provided = iconLibraryCurrentProvidedMetadata?.[item.key] || {};
            const metadata = { categories: item.categories.filter(value => value !== "Uncategorized") };
            const description = provided.description || ai.description || item.project?.description;
            if (description) metadata.description = description;
            if (provided.meaning) metadata.meaning = provided.meaning;
            const tags = [...new Set([...(provided.tags || []), ...(sourceMeta.tags || [])])];
            const aliases = [...new Set([...(provided.aliases || []), ...(sourceMeta.aliases || [])])];
            const searchTerms = [...new Set([...(provided.searchTerms || []), ...(ai.searchTerms || [])])];
            if (tags.length) metadata.tags = tags;
            if (aliases.length) metadata.aliases = aliases;
            if (searchTerms.length) metadata.searchTerms = searchTerms;
            if (provided.useCases?.length) metadata.useCases = provided.useCases;
            if (provided.relatedConcepts?.length) metadata.relatedConcepts = provided.relatedConcepts;

            if (Array.isArray(item.project?.data?.shapes) && item.project.data.shapes.length) {
                const svgReference = compactSVGForMetadata(
                    generateSVGFromShapes(
                    sanitizeProjectShapesForUse(item.project.data.shapes),
                    "original"
                )
                );
                if (svgReference) metadata.svg = svgReference;
            }
            return [item.name, metadata];
        });
        if (!output.length) {
            showToast("There are no icons matching the current Library filters to copy.", "info");
            return;
        }

        const progress = readIconMetadataCopyProgress();
        const currentNames = output.map(([name]) => normalizeLibraryIconName(name));
        const uniqueCurrentNames = [...new Set(currentNames)];

        // Keep progress by icon name, not by generated JSON. Metadata edits therefore
        // cannot restart the sequence or cause already-copied icons to repeat.
        const currentSet = new Set(uniqueCurrentNames);
        const cycleSet = new Set(progress.cycleNames);
        if (progress.cycleNames.length && [...cycleSet].some(name => !currentSet.has(name))) {
            // A narrower filter is being used: retain the overall copied-name history.
        }
        let remaining = output.filter(([name]) =>
            !progress.copiedNames.has(normalizeLibraryIconName(name))
        );

        // If every icon in the current selection was already copied, start a fresh
        // cycle only now, rather than resetting when metadata content changes.
        if (!remaining.length) {
            progress.copiedNames.clear();
            progress.cycleNames = uniqueCurrentNames;
            remaining = output.slice();
        } else {
            progress.cycleNames = [...new Set([...progress.cycleNames, ...uniqueCurrentNames])];
        }

        const batchTargetCharacters = 20000;
        const batches = [];
        let currentBatch = [];
        remaining.forEach(entry => {
            const candidate = [...currentBatch, entry];
            const candidateText = JSON.stringify(Object.fromEntries(candidate), null, 2);
            if (currentBatch.length && candidateText.length > batchTargetCharacters) {
                batches.push(currentBatch);
                currentBatch = [entry];
            } else currentBatch = candidate;
        });
        if (currentBatch.length) batches.push(currentBatch);

        const batch = batches[0];
        const text = JSON.stringify(Object.fromEntries(batch), null, 2);
        try {
            try {
                await navigator.clipboard.writeText(text);
            } catch (clipboardError) {
                const textarea = document.createElement("textarea");
                textarea.value = text;
                textarea.style.position = "fixed";
                textarea.style.opacity = "0";
                document.body.appendChild(textarea);
                textarea.select();
                const copied = document.execCommand("copy");
                textarea.remove();
                if (!copied) throw clipboardError;
            }

            batch.forEach(([name]) => progress.copiedNames.add(normalizeLibraryIconName(name)));
            saveIconMetadataCopyProgress(progress);

            const remainingCount = remaining.length - batch.length;
            const totalForCurrentSelection = uniqueCurrentNames.length;
            const copiedForCurrentSelection = uniqueCurrentNames.filter(name => progress.copiedNames.has(name)).length;
            const isComplete = copiedForCurrentSelection >= totalForCurrentSelection;
            if (iconLibraryCopyCategoryMetadataButton) {
                iconLibraryCopyCategoryMetadataButton.textContent = (copiedForCurrentSelection === 0 || isComplete) ? "Copy MD" : copiedForCurrentSelection + "/" + totalForCurrentSelection + " done";
                iconLibraryCopyCategoryMetadataButton.title = isComplete
                    ? "All icons copied"
                    : remainingCount + " remaining";
            }

            showToast(
                "Copied " + batch.length + " icon(s) — " + remainingCount +
                " remaining in this selection, " + text.length.toLocaleString() + " characters.",
                "success"
            );
        } catch (error) {
            showToast("Clipboard access was blocked by the browser. Try clicking Copy again.", "error");
        }
    });

    copyAvailableCategoriesButton?.addEventListener("click", async () => {
        const categories = getAllIconCategories();
        const categoryText = categories.join("\n");

        try {
            await navigator.clipboard.writeText(categoryText);
            showToast(`Copied ${categories.length} available categories.`, "success");
        } catch (error) {
            const textarea = document.createElement("textarea");
            textarea.value = categoryText;
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.select();
            const copied = document.execCommand("copy");
            textarea.remove();

            showToast(
                copied
                    ? `Copied ${categories.length} available categories.`
                    : "Clipboard access was blocked by the browser.",
                copied ? "success" : "error"
            );
        }
    });

    iconLibraryCopyNamesButton?.addEventListener("click", async () => {
        const entries = getIconLibraryEntries();
        const projectMap = getIconLibraryProjectMap();
        const savedNames = getIconLibrarySavedNames();
        const providedMetadata = getIconLibraryUserMetadata();
        const query = String(iconLibrarySearchInput?.value || "").trim().toLowerCase();
        const categoryFilter = iconLibraryCategoryFilter?.value || "all";
        const sourceFilter = iconLibrarySourceFilter?.value || "all";
        const words = query.split(/\s+/).filter(Boolean);
        const names = entries.filter(([name, record]) => {
            if (iconLibrarySavedOnly && !savedNames.has(normalizeLibraryIconName(name))) return false;
            if (sourceFilter !== "all" && getIconLibraryCategorySource(name, projectMap, providedMetadata) !== sourceFilter) return false;
            const categories = getIconLibraryCategories(name, record, projectMap, providedMetadata);
            if (categoryFilter === "__uncategorized__" && !categories.includes("Uncategorized")) return false;
            if (categoryFilter !== "all" && categoryFilter !== "__uncategorized__" &&
                !categories.includes(categoryFilter)) return false;
            if (!words.length) return true;
            const sourceMeta = record?.lucide || {};
            const ai = record?.ai || {};
            const project = projectMap.get(normalizeLibraryIconName(name));
            const projectData = project?.data && typeof project.data === "object" ? project.data : {};
            const searchable = [
                name, ai.description, project?.description, project?.keywords,
                project?.searchTerms, projectData.description, projectData.keywords,
                ...(Array.isArray(sourceMeta.tags) ? sourceMeta.tags : []),
                ...(Array.isArray(sourceMeta.aliases) ? sourceMeta.aliases : []),
                ...(Array.isArray(sourceMeta.categories) ? sourceMeta.categories : []),
                ...(Array.isArray(ai.searchTerms) ? ai.searchTerms : []),
                ...(Array.isArray(providedMetadata[normalizeLibraryIconName(name)]?.searchTerms) ? providedMetadata[normalizeLibraryIconName(name)].searchTerms : []),
                ...categories
            ].flat().filter(Boolean).join(" ").toLowerCase();
            return words.every(word => searchable.includes(word));
        }).map(([name]) => name);

        if (!names.length) {
            showToast("There are no icon names to copy.", "info");
            return;
        }

        try {
            await navigator.clipboard.writeText(names.join("\n"));
            showToast(`Copied ${names.length.toLocaleString()} icon names.`, "success");
        } catch (error) {
            const textarea = document.createElement("textarea");
            textarea.value = names.join("\n");
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.select();
            const copied = document.execCommand("copy");
            textarea.remove();
            showToast(copied
                ? `Copied ${names.length.toLocaleString()} icon names.`
                : "Clipboard access was blocked by the browser.", copied ? "success" : "error");
        }
    });

    // Keep the existing navigation as a topbar sibling for the responsive layout.
    function syncTabletGalleryMenuPlacement() {
        const topbar = document.querySelector(".topbar");
        const menu = topbar?.querySelector(":scope > .menu") ||
            topbar?.querySelector(".topbar-brand > .menu");

        if (!topbar || !menu) return;

        if (menu.parentElement !== topbar) {
            const actions = topbar.querySelector(":scope > .actions");
            topbar.insertBefore(menu, actions || null);
        }
    }

    syncTabletGalleryMenuPlacement();
    window.addEventListener("resize", syncTabletGalleryMenuPlacement);

    function updateGallerySpaceUI() {
        const isOfficial = activeGallerySpace === "official";
        // Both spaces use the exact same Gallery interface; only the data source changes.
        if (galleryContent) galleryContent.dataset.gallerySpace = activeGallerySpace;
        const gallerySpaceLabel = document.getElementById("gallery-space-label");
        if (gallerySpaceLabel) {
            gallerySpaceLabel.textContent = isOfficial ? "Gallery (Official)" : "Gallery (Private)";
        }
        if (gallerySpaceToggle) {
            const label = isOfficial
                ? "Switch to Private Space"
                : "Switch to Official Gallery";
            gallerySpaceToggle.setAttribute("title", label);
            gallerySpaceToggle.setAttribute("aria-label", label);
        }
        if (homeEditButton) {
            const canCreateOfficial = !!window.IconMakerSupabase?.isOfficialPublisher?.();
            const showCreateButton = !isOfficial || canCreateOfficial;
            homeEditButton.hidden = !showCreateButton;
            homeEditButton.setAttribute("aria-hidden", String(!showCreateButton));
            homeEditButton.disabled = !showCreateButton;
            const buttonLabel = homeEditButton.querySelector("span");
            if (buttonLabel) buttonLabel.textContent = isOfficial ? "＋ New Official Icon" : "＋ New Private Icon";
            homeEditButton.title = isOfficial
                ? "Create a new icon in the Official Gallery"
                : "Create a new icon in your Private Gallery";
        }
        const toggleIcon = document.getElementById("gallery-space-toggle");
        if (toggleIcon) toggleIcon.style.transform = isOfficial ? "rotate(180deg)" : "";
    }

    function setGallerySpace(space) {
        const requestedSpace = space === "official" ? "official" : "private";
        if (requestedSpace === "private" && !window.IconMakerSupabase?.getSession?.()) {
            window.IconMakerSupabase?.openAuthModal?.();
            showToast("Sign in to access your Private Library.", "info");
            return;
        }
        activeGallerySpace = requestedSpace;
        try {
            localStorage.setItem(GALLERY_SPACE_STORAGE_KEY, activeGallerySpace);
        } catch (error) {
            console.warn("Could not save gallery space preference:", error);
        }
        updateGallerySpaceUI();
        renderHomeProjects();
        renderManagementTable();
        renderUnfinishedProjects();
        updateIconLibraryMultiSelectionUI();
    }

    function renderHomeProjects() {
        if (!homeProjectGrid) return;
        homeProjectGrid.innerHTML = "";
        const isCategoryRows =
            galleryViewCategory === "categories" && !selectedCategoryFilter;

        homeProjectGrid.classList.toggle("categories-layout", isCategoryRows);

        const allGalleryProjects = getAllGalleryProjects();
        const activeSpaceProjects = allGalleryProjects.filter(project => project._gallerySpace === activeGallerySpace);
        const allFinished = activeSpaceProjects;
        let finished = [...activeSpaceProjects];

        // All, Recent, and Favorites are all scoped to the currently selected space.
        if (activeHomeTab === "recent") {
            const recentOrder = new Map(
                galleryRecentItems
                    .filter(item => item.space === activeGallerySpace)
                    .map((item, index) => [item.key, index])
            );
            finished = finished
                .filter(project => recentOrder.has(getGalleryProjectKey(project, project._gallerySpace)))
                .sort((a, b) => recentOrder.get(getGalleryProjectKey(a, a._gallerySpace)) - recentOrder.get(getGalleryProjectKey(b, b._gallerySpace)));
        } else if (activeHomeTab === "favorites") {
            finished = finished.filter(project => project.favorite);
        }

        // Populate alphabetical category list in sidebar
        const categoryCounts = {};
        allFinished.forEach(project => {
            getProjectCategories(project).forEach(category => {
                categoryCounts[category] = (categoryCounts[category] || 0) + 1;
            });
        });
        const sortedCategories = Object.keys(categoryCounts).sort((a, b) => a.localeCompare(b));

        if (categoriesAlphabeticalList) {
            categoriesAlphabeticalList.innerHTML = "";
            sortedCategories.forEach(cat => {
                const item = document.createElement("button");
                item.type = "button";
                item.className = `cat-list-pill ${selectedCategoryFilter === cat ? "active" : ""}`;
                const nameNode = document.createElement("span");
                const countNode = document.createElement("span");
                nameNode.className = "cat-pill-name";
                countNode.className = "cat-pill-count";
                nameNode.textContent = String(cat);
                countNode.textContent = String(categoryCounts[cat]);
                item.append(nameNode, countNode);
                item.addEventListener("click", () => {
                    selectedCategoryFilter = selectedCategoryFilter === cat ? null : cat;
                    renderHomeProjects();
                });
                categoriesAlphabeticalList.appendChild(item);
            });
        }

        if (clearCategoryFilterBtn) {
            clearCategoryFilterBtn.style.display = selectedCategoryFilter ? "inline-block" : "none";
        }

        // Category Select Dropdown in Toolbar
        if (homeCategorySelect) {
            const previous = homeCategorySelect.value;
            homeCategorySelect.innerHTML = `<option value="all">All categories</option>`;

            sortedCategories.forEach(cat => {
                const opt = document.createElement("option");
                opt.value = cat;
                opt.textContent = `${cat} (${categoryCounts[cat]})`;
                homeCategorySelect.appendChild(opt);
            });

            if (sortedCategories.includes(previous)) {
                homeCategorySelect.value = previous;
            }
        }
        homeCategoryDropdown?.refresh();

        const activeCategory = homeCategorySelect?.value || "all";
        if (selectedCategoryFilter) {
            finished = finished.filter(project => getProjectCategories(project).includes(selectedCategoryFilter));
        } else if (activeCategory !== "all") {
            finished = finished.filter(project => getProjectCategories(project).includes(activeCategory));
        }

        // Search Filter (only matches name, category, or specific keywords; no default "icon" match)
        const query = homeSearchInput?.value.trim().toLowerCase();
        if (clearSearchBtn) {
            clearSearchBtn.style.display = query ? "block" : "none";
        }

        if (query) {
            const words = query.split(/\s+/).filter(Boolean);
            finished = finished.filter(p => {
                const text = `${p.name || ""} ${getProjectCategories(p).join(" ")} ${getProjectSearchTerms(p).join(" ")}`.toLowerCase();
                return words.every(w => text.includes(w));
            });
        }

        // Sorting
        const sortVal = homeSortSelect?.value || "newest";
        finished.sort((a, b) => {
            const dateA = Date.parse(a.savedAt) || 0;
            const dateB = Date.parse(b.savedAt) || 0;
            const nameA = (a.name || "").toLowerCase();
            const nameB = (b.name || "").toLowerCase();

            if (sortVal === "newest") return dateB - dateA;
            if (sortVal === "oldest") return dateA - dateB;
            if (sortVal === "az") return nameA.localeCompare(nameB);
            if (sortVal === "za") return nameB.localeCompare(nameA);
            return 0;
        });

        // View Mode Class
        homeProjectGrid.classList.toggle("list-view", homeViewMode === "list");

        if (finished.length === 0) {
            const msg = query
                ? `No icons matching "${query}"`
                : activeGallerySpace === "official"
                    ? "No icons have been published to the Official Gallery yet."
                    : "No finished projects yet.";
            const emptyMessage = document.createElement("p");
            emptyMessage.className = "home-no-results";
            emptyMessage.textContent = msg;
            homeProjectGrid.replaceChildren(emptyMessage);
            updateProjectCounters();
            return;
        }

        if (!document.documentElement.dataset.galleryTouchTooltips) {
            document.documentElement.dataset.galleryTouchTooltips = "true";
            let activeTouchCard = null;

            const updateTouchTooltip = (target) => {
                const nextCard = target?.closest?.(".home-project-card") || null;
                if (activeTouchCard && activeTouchCard !== nextCard) {
                    activeTouchCard.classList.remove("touch-tooltip-active");
                }
                activeTouchCard = nextCard;
                if (activeTouchCard) {
                    activeTouchCard.classList.add("touch-tooltip-active");
                    const tooltip = activeTouchCard.querySelector(".home-card-tooltip");
                    if (tooltip) {
                        const cardRect = activeTouchCard.getBoundingClientRect();
                        const tooltipWidth = tooltip.getBoundingClientRect().width;
                        const halfWidth = tooltipWidth / 2;
                        const viewportCenter = Math.max(
                            12 + halfWidth,
                            Math.min(window.innerWidth - 12 - halfWidth, cardRect.left + cardRect.width / 2)
                        );
                        tooltip.style.left = `${viewportCenter - cardRect.left}px`;
                    }
                }
            };

            // On hybrid laptops, a touch can leave the browser's emulated :hover
            // stuck on the first card. While touch interaction is active, let the
            // class below control the tooltip instead of the emulated hover state.
            document.addEventListener("touchstart", event => {
                document.documentElement.classList.add("gallery-touch-mode", "touch-hover-disabled");
                const touch = event.touches[0];
                if (touch) updateTouchTooltip(document.elementFromPoint(touch.clientX, touch.clientY));
            }, { passive: true });

            document.addEventListener("touchmove", event => {
                const touch = event.touches[0];
                if (touch) updateTouchTooltip(document.elementFromPoint(touch.clientX, touch.clientY));
            }, { passive: true });

            const clearTouchTooltip = () => {
                if (activeTouchCard) activeTouchCard.classList.remove("touch-tooltip-active");
                activeTouchCard = null;
            };
            document.addEventListener("touchend", clearTouchTooltip, { passive: true });
            document.addEventListener("touchcancel", clearTouchTooltip, { passive: true });

            // Only a real mouse/trackpad pointer should leave touch mode.
            // Browsers can emit compatibility mousemove events after touch,
            // which would otherwise re-enable the stale emulated :hover state.
            document.addEventListener("pointermove", event => {
                if (event.pointerType === "mouse") {
                    document.documentElement.classList.remove("gallery-touch-mode", "touch-hover-disabled");
                }
            }, { passive: true });
        }

        function createHomeProjectCard(project) {
            const card = document.createElement("div");
            card.className = `home-project-card ${selectedHomeProject?.id === project.id ? "active" : ""
                }`;
            card.dataset.projectId = project.id;
            card.tabIndex = 0;

            const preview = document.createElement("div");
            preview.className = "home-project-preview";

            if (project.thumbnail) {
                preview.innerHTML = sanitizeSVGPreview(project.thumbnail) || "";
            } else {
                preview.textContent = "✦";
            }

            const tooltip = document.createElement("div");
            tooltip.className = "home-card-tooltip";
            const tooltipText = document.createElement("span");
            tooltipText.className = "home-card-tooltip-text";
            tooltipText.textContent = project.name || "Untitled icon";
            tooltip.appendChild(tooltipText);

            const starBtn = document.createElement("button");
            starBtn.type = "button";
            starBtn.className = `home-card-fav-star ${isGalleryProjectFavorite(project) ? "active" : ""}`;
            starBtn.innerHTML = isGalleryProjectFavorite(project) ? "★" : "☆";
            starBtn.title = "Toggle Favorite";

            starBtn.addEventListener("click", e => {
                e.stopPropagation();

                // On compact screens, favorites are managed only from the
                // selected project's preview panel, never directly on a tile.
                if (window.matchMedia("(max-width: 760px)").matches) return;

                const isFavorite = !isGalleryProjectFavorite(project);
                setGalleryProjectFavorite(project, isFavorite);
                starBtn.classList.toggle("active", isFavorite);
                starBtn.innerHTML = isFavorite ? "★" : "☆";
                if (activeHomeTab === "favorites" && !isFavorite) renderHomeProjects();
            });

            card.appendChild(preview);

            if (homeViewMode === "list") {
                const infoCol = document.createElement("div");
                infoCol.className = "home-project-info-col";

                const name = document.createElement("span");
                name.className = "home-project-name";
                name.textContent = project.name || "Untitled icon";
                const cat = document.createElement("span");
                cat.className = "home-project-category";
                cat.textContent = `${getProjectCategories(project).join(", ")} • ${new Date(project.savedAt).toLocaleDateString()}`;

                infoCol.appendChild(name);
                infoCol.appendChild(cat);
                card.appendChild(infoCol);
            } else {
                const name = document.createElement("span");
                name.className = "home-project-name";
                name.textContent = project.name || "Untitled icon";
                card.appendChild(name);
            }

            card.appendChild(tooltip);

            const positionTooltipWithinViewport = () => {
                const cardRect = card.getBoundingClientRect();
                const tooltipWidth = tooltip.getBoundingClientRect().width;
                const halfWidth = tooltipWidth / 2;
                const sidebar = document.querySelector(".home-sidebar");
                const sidebarRect = sidebar?.getBoundingClientRect();
                const sidebarVisible = sidebarRect && sidebarRect.width > 0 &&
                    sidebarRect.right > 0 && sidebarRect.left < window.innerWidth &&
                    window.innerWidth > 760;
                const minCenter = sidebarVisible
                    ? Math.max(12 + halfWidth, sidebarRect.right + 12 + halfWidth)
                    : 12 + halfWidth;
                const maxCenter = window.innerWidth - 12 - halfWidth;
                const preferredCenter = cardRect.left + cardRect.width / 2;
                const tooltipCenter = minCenter <= maxCenter
                    ? Math.max(minCenter, Math.min(maxCenter, preferredCenter))
                    : Math.max(12 + halfWidth, Math.min(maxCenter, preferredCenter));
                tooltip.style.left = `${tooltipCenter - cardRect.left}px`;
            };

            const updateTooltipNameOverflow = () => {
                const maxDistance = tooltipText.scrollWidth - tooltip.clientWidth + 2;
                if (maxDistance > 2) {
                    tooltipText.classList.add("is-overflowing");
                    tooltipText.style.setProperty("--tooltip-scroll-distance", `${-maxDistance}px`);
                    tooltipText.style.setProperty("--tooltip-scroll-duration", `${Math.max(2.2, maxDistance / 24)}s`);
                } else {
                    tooltipText.classList.remove("is-overflowing");
                }
            };

            requestAnimationFrame(updateTooltipNameOverflow);
            card.addEventListener("pointerenter", event => {
                if (event.pointerType !== "mouse" || document.documentElement.classList.contains("touch-hover-disabled")) return;
                positionTooltipWithinViewport();
                updateTooltipNameOverflow();
            });

            card.appendChild(starBtn);

            card.addEventListener("click", () => showProjectPreview(project));
            card.addEventListener("keydown", e => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    showProjectPreview(project);
                }
            });

            return card;
        }



        if (galleryViewCategory === "categories" && !selectedCategoryFilter) {
            const grouped = {};

            finished.forEach(project => {
                getProjectCategories(project).forEach(category => {
                    if (!grouped[category]) grouped[category] = [];
                    grouped[category].push(project);
                });
            });

            Object.keys(grouped).sort((a, b) => a.localeCompare(b))
                .forEach(catName => {
                    const groupContainer = document.createElement("div");
                    groupContainer.className = "gallery-category-group";
                    groupContainer.dataset.category = catName;

                    const header = document.createElement("div");
                    header.className = "gallery-category-header";
                    const title = document.createElement("span");
                    title.className = "cat-header-title";
                    title.textContent = catName;
                    const count = document.createElement("span");
                    count.className = "cat-header-count";
                    count.textContent = `${grouped[catName].length} ${grouped[catName].length === 1 ? "icon" : "icons"}`;
                    header.append(title, count);

                    const cardsGrid = document.createElement("div");
                    cardsGrid.className = "gallery-category-cards";

                    grouped[catName].forEach(p => {
                        cardsGrid.appendChild(createHomeProjectCard(p));
                    });

                    groupContainer.append(header, cardsGrid);
                    homeProjectGrid.appendChild(groupContainer);
                });
        } else {
            finished.forEach(project => {
                homeProjectGrid.appendChild(createHomeProjectCard(project));
            });
        }



        updateGlobalCustomizationState(false);
        updateProjectCounters();
        syncTabletGalleryMenuPlacement();
    }

    function updateHomeProjectSelection() {
        document.querySelectorAll(".home-project-card").forEach(card => {
            card.classList.toggle(
                "active",
                card.dataset.projectId === selectedHomeProject?.id
            );
        });
    }

    viewModeAllBtn?.addEventListener("click", () => {
        viewModeAllBtn.classList.add("active");
        viewModeCategoriesBtn?.classList.remove("active");
        galleryViewCategory = "all";
        const categoryBackButton = document.getElementById("category-gallery-back-button");
        if (categoryBackButton) categoryBackButton.hidden = true;
        renderHomeProjects();
    });

    viewModeCategoriesBtn?.addEventListener("click", () => {
        viewModeCategoriesBtn.classList.add("active");
        viewModeAllBtn?.classList.remove("active");
        galleryViewCategory = "categories";
        const categoryBackButton = document.getElementById("category-gallery-back-button");
        if (categoryBackButton) categoryBackButton.hidden = true;
        renderHomeProjects();
    });

    document.getElementById("category-gallery-back-button")?.addEventListener("click", () => {
        const categoryBackButton = document.getElementById("category-gallery-back-button");
        if (categoryBackButton) categoryBackButton.hidden = true;

        galleryViewCategory = "all";
        selectedCategoryFilter = null;
        viewModeAllBtn?.classList.add("active");
        viewModeCategoriesBtn?.classList.remove("active");
        if (homeCategorySelect) {
            homeCategorySelect.value = "all";
            homeCategoryDropdown?.refresh();
        }

        renderHomeProjects();
        homeProjectGrid?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    clearCategoryFilterBtn?.addEventListener("click", () => {
        selectedCategoryFilter = null;
        renderHomeProjects();
    });

    homeTabs.forEach(tab => {
        tab.addEventListener("click", () => {
            homeTabs.forEach(t => t.classList.remove("active"));
            tab.classList.add("active");
            activeHomeTab = tab.dataset.tab;
            renderHomeProjects();
        });
    });

    homeViewToggleBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            homeViewToggleBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            homeViewMode = btn.dataset.view;
            try {
                localStorage.setItem(VIEW_MODE_STORAGE_KEY, homeViewMode);
            } catch (e) { }
            renderHomeProjects();
        });
    });

    homeSearchInput?.addEventListener("input", renderHomeProjects);
    homeSortSelect?.addEventListener("change", renderHomeProjects);
    homeCategorySelect?.addEventListener("change", renderHomeProjects);

    clearSearchBtn?.addEventListener("click", () => {
        if (homeSearchInput) homeSearchInput.value = "";
        renderHomeProjects();
    });

    // Preview Drawer Helpers
    function getPreviewSVG(project, strokeW = null) {
        if (!project?.thumbnail) return "";

        const color = globalIconColor?.value ||
            (document.body.classList.contains("light-theme")
                ? "#000000"
                : "#FFFFFF");

        const stroke = strokeW ?? (Number(globalStrokeWidth?.value) || 2);

        let svg = sanitizeSVGPreview(project.thumbnail);
        if (!svg) return "";

        svg = svg.replace(
            /(stroke|fill)="(?!none)[^"]*"/g,
            (match, attribute) => `${attribute}="${color}"`
        );

        svg = svg.replace(
            /stroke-width="[^"]*"/g,
            `stroke-width="${stroke}"`
        );

        svg = applyGalleryStrokeStyleToSVG(svg);
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    let projectCategoryListExpanded = false;
    let projectSearchTermsExpanded = false;

    function createProjectCategoryButton(category) {
        const badge = document.createElement("button");
        badge.type = "button";
        badge.className = "project-category";
        badge.textContent = category;
        badge.title = `Show the gallery's "${category}" category`;
        badge.addEventListener("click", () => {
            galleryViewCategory = "categories";
            selectedCategoryFilter = null;

            if (viewModeCategoriesBtn) viewModeCategoriesBtn.classList.add("active");
            viewModeAllBtn?.classList.remove("active");

            if (homeCategorySelect) {
                homeCategorySelect.value = "all";
                homeCategoryDropdown?.refresh();
            }

            renderHomeProjects();
            closeProjectPreview();

            const categoryBackButton = document.getElementById("category-gallery-back-button");
            if (categoryBackButton) categoryBackButton.hidden = false;

            const targetGroup = Array.from(
                homeProjectGrid?.querySelectorAll(".gallery-category-group") || []
            ).find(group => group.dataset.category === category);

            targetGroup?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
        return badge;
    }

    function renderProjectCategoryBadges(project) {
        if (!projectCategoryBadge) return;

        projectCategoryBadge.replaceChildren();
        const categories = getProjectCategories(project);
        const items = categories.length ? categories : ["Uncategorized"];
        const limit = 7;
        const expanded = projectCategoryListExpanded;

        items.forEach((category, index) => {
            const badge = createProjectCategoryButton(category);
            if (!expanded && index >= limit) badge.hidden = true;
            projectCategoryBadge.appendChild(badge);
        });

        if (items.length > limit) {
            const more = document.createElement("button");
            more.type = "button";
            more.className = "drawer-more-toggle";
            more.textContent = expanded ? "Show less" : `+${items.length - limit} more`;
            more.setAttribute("aria-expanded", String(expanded));
            more.addEventListener("click", () => {
                projectCategoryListExpanded = !projectCategoryListExpanded;
                renderProjectCategoryBadges(project);
            });
            projectCategoryBadge.appendChild(more);
        }

        projectCategoryBadge.classList.toggle("is-expanded", expanded);
    }

    function renderProjectSearchTerms(project) {
        if (!projectSearchTerms) return;

        projectSearchTerms.replaceChildren();
        const terms = getProjectSearchTerms(project)
            .map(term => String(term).trim())
            .filter(Boolean);
        const tags = terms.map(term => {
            const tag = document.createElement("span");
            tag.className = "project-search-term";
            tag.textContent = term;
            projectSearchTerms.appendChild(tag);
            return tag;
        });

        if (!tags.length) return;

        const more = document.createElement("button");
        more.type = "button";
        more.className = "drawer-more-toggle search-terms-more-toggle";
        more.textContent = "Show less";
        more.addEventListener("click", () => {
            projectSearchTermsExpanded = !projectSearchTermsExpanded;
            renderProjectSearchTerms(project);
        });
        projectSearchTerms.appendChild(more);

        if (projectSearchTermsExpanded) {
            projectSearchTerms.classList.add("is-expanded");
            more.textContent = "Show less";
            return;
        }

        projectSearchTerms.classList.remove("is-expanded");
        const availableWidth = projectSearchTerms.clientWidth;
        const gap = parseFloat(getComputedStyle(projectSearchTerms).columnGap) || 6;
        let usedWidth = 0;
        let visibleCount = 0;

        const allTagsWidth = tags.reduce((sum, tag) => sum + tag.getBoundingClientRect().width, 0)
            + gap * Math.max(0, tags.length - 1);

        if (allTagsWidth <= availableWidth) {
            more.remove();
            tags.forEach(tag => { tag.hidden = false; });
            return;
        }

        // Reserve space for the "+N more" control, then fit as many tags as possible.
        for (let i = 0; i < tags.length; i++) {
            const remaining = tags.length - i - 1;
            more.textContent = `+${remaining + 1} more`;
            const required = tags[i].getBoundingClientRect().width;
            const toggleWidth = more.getBoundingClientRect().width;
            const nextWidth = usedWidth + (visibleCount ? gap : 0) + required;
            const totalWidth = nextWidth + gap + toggleWidth;

            if (totalWidth > availableWidth) break;
            usedWidth = nextWidth;
            visibleCount++;
        }

        tags.forEach((tag, index) => { tag.hidden = index >= visibleCount; });
        more.textContent = `+${tags.length - visibleCount} more`;
        more.setAttribute("aria-expanded", "false");
    }

    function ensureProjectCategoryEditor() {
        document.getElementById("project-edit-categories")?.remove();
        return null;

        if (!projectCategoryBadge?.parentElement) return null;

        let button = document.getElementById("project-edit-categories");
        let panel = document.getElementById("project-category-editor");

        if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.id = "project-edit-categories";
            button.textContent = "Edit categories";
            button.style.cssText = "margin-left:8px;padding:5px 9px;border:1px solid var(--border-color,#64748b);border-radius:7px;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:12px;";
            projectCategoryBadge.parentElement.appendChild(button);
        }

        if (!panel) {
            panel = document.createElement("div");
            panel.id = "project-category-editor";
            panel.hidden = true;
            panel.style.cssText = "margin-top:10px;padding:12px;border:1px solid var(--border-color,#64748b);border-radius:10px;max-height:240px;overflow:auto;background:var(--panel-bg,rgba(127,127,127,.08));";
            projectCategoryBadge.parentElement.appendChild(panel);
        }

        button.onclick = () => {
            const project = selectedHomeProject;
            if (!project) return;
            panel.innerHTML = "";

            const heading = document.createElement("strong");
            heading.textContent = "Choose all categories that apply";
            heading.style.display = "block";
            heading.style.marginBottom = "9px";
            panel.appendChild(heading);

            const selected = new Set(getProjectCategories(project));
            getAllIconCategories().forEach(category => {
                const label = document.createElement("label");
                label.style.cssText = "display:flex;align-items:center;gap:8px;padding:4px 0;cursor:pointer;";
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.value = category;
                checkbox.checked = selected.has(category);
                const text = document.createElement("span");
                text.textContent = category;
                label.append(checkbox, text);
                panel.appendChild(label);
            });

            const actions = document.createElement("div");
            actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;";

            const save = document.createElement("button");
            save.type = "button";
            save.textContent = "Save categories";
            save.onclick = () => {
                const chosen = [...panel.querySelectorAll('input[type="checkbox"]:checked')].map(input => input.value);
                if (!setProjectManualCategories(project, chosen)) {
                    showToast("Select at least one category.", "error");
                    return;
                }
                saveProjectManager();
                panel.hidden = true;
                renderProjectCategoryBadges(project);
                renderHomeProjects();
                renderManagementTable();
                showToast("Manual categories saved.", "success");
            };

            const automatic = document.createElement("button");
            automatic.type = "button";
            automatic.textContent = "Use keyword categories";
            automatic.onclick = () => {
                project.manualCategories = null;
                refreshProjectAutomaticCategories(project);
                saveProjectManager();
                panel.hidden = true;
                renderProjectCategoryBadges(project);
                renderHomeProjects();
                renderManagementTable();
                showToast("Keyword categories restored.", "success");
            };

            const cancel = document.createElement("button");
            cancel.type = "button";
            cancel.textContent = "Cancel";
            cancel.onclick = () => { panel.hidden = true; };

            actions.append(save, automatic, cancel);
            panel.appendChild(actions);
            panel.hidden = false;
        };

        return { button, panel };
    }

    function isCurrentUserOfficialPublisher() {
        return !!window.IconMakerSupabase?.isOfficialPublisher?.();
    }

    function startNewOfficialProject() {
        if (!isCurrentUserOfficialPublisher()) {
            showToast("Only an authorized Official Publisher can create Official icons. Switch to Private Gallery to create a private icon.", "error");
            return false;
        }
        if (!window.IconMakerSupabase?.getSession?.()) {
            window.IconMakerSupabase?.openAuthModal?.();
            showToast("Sign in with an Official Publisher account to create an Official icon.", "info");
            return false;
        }
        if (officialEditSession) {
            showToast("Finish or cancel the current Official editor session first.", "info");
            return false;
        }
        if (saveProjectToBrowser() === false) {
            showToast("Could not save your current project before opening the Official editor.", "error");
            return false;
        }

        const managerSnapshot = structuredClone(projectManager);
        const workingProject = createProject({
            version: PROJECT_FORMAT_VERSION,
            savedAt: new Date().toISOString(),
            selectedShapeIndex: -1,
            settings: {
                showCoordinates: false,
                showGridHighlight: false,
                pathStyle: "straight"
            },
            shapes: []
        });

        projectManager.projects.push(workingProject);
        projectManager.activeProjectId = workingProject.id;
        officialEditSession = {
            mode: "create",
            sourceProject: null,
            managerSnapshot,
            previousActiveProjectId: managerSnapshot.activeProjectId,
            workingProject
        };

        activeGallerySpace = "official";
        try { localStorage.setItem(GALLERY_SPACE_STORAGE_KEY, "official"); } catch (_) {}
        updateGallerySpaceUI();

        if (!restoreProjectFromBrowser()) {
            finishOfficialEdit(null);
            showToast("Could not start a new Official icon project.", "error");
            return false;
        }

        resetProjectHistory();
        renderUnfinishedProjects();
        updateActiveProjectNameDisplay();
        ensureOfficialEditorBar();
        closeProjectPreview();
        homeScreen?.classList.remove("show");
        openIconEditor();
        showToast("New Official icon project started.", "info");
        return true;
    }

    function startNewProjectInActiveGallery() {
        if (activeGallerySpace === "official") {
            return startNewOfficialProject();
        }
        createNewProject();
        openIconEditor();
        return true;
    }

    function ensureOfficialEditorBar() {
        // New Official icons use the editor's existing Finish button. Do not
        // show a separate floating creation banner or a redundant Cancel action.
        if (officialEditSession?.mode === "create") {
            document.getElementById("official-editor-bar")?.remove();
            return null;
        }

        let bar = document.getElementById("official-editor-bar");
        if (bar) return bar;

        bar = document.createElement("div");
        bar.id = "official-editor-bar";
        bar.className = "official-editor-bar";
        bar.innerHTML = `
            <span class="official-editor-bar-label">Editing Official icon</span>
            <span class="official-editor-bar-hint">Changes are a draft until you save them</span>
            <div class="official-editor-bar-actions">
                <button type="button" data-official-save>Save to Official</button>
            </div>`;
        document.body.appendChild(bar);

        bar.querySelector("[data-official-save]")?.addEventListener("click", async event => {
            if (!officialEditSession || officialEditSession.mode === "create") return;
            const button = event.currentTarget;
            button.disabled = true;
            const oldLabel = button.textContent;
            button.textContent = "Saving…";
            try {
                const working = officialEditSession.workingProject;
                working.data = getProjectData();
                working.savedAt = new Date().toISOString();
                working.thumbnail = generateSVG(working.finishStrokeColor === "white" ? "white" : "original");
                const saved = await window.IconMakerSupabase.saveOfficialProject(working);
                finishOfficialEdit(saved);
                showToast(`"${saved.name || "Official icon"}" updated in the Official Library.`, "success");
            } catch (error) {
                console.error("Could not save Official icon:", error);
                showToast(error?.message || "Could not save this Official icon.", "error");
            } finally {
                button.disabled = false;
                button.textContent = oldLabel;
            }
        });
        return bar;
    }

    function finishOfficialEdit(savedProject) {
        const session = officialEditSession;
        if (!session) return;
        officialEditSession = null;
        document.getElementById("official-editor-bar")?.remove();

        projectManager = session.managerSnapshot;
        const previousProjectExists = session.previousActiveProjectId &&
            projectManager.projects.some(project => String(project.id) === String(session.previousActiveProjectId));
        if (previousProjectExists) {
            projectManager.activeProjectId = session.previousActiveProjectId;
            restoreProjectFromBrowser();
        } else if (projectManager.projects.length) {
            projectManager.activeProjectId = projectManager.projects[0].id;
            restoreProjectFromBrowser();
        }
        resetProjectHistory();
        renderUnfinishedProjects();
        updateActiveProjectNameDisplay();

        if (savedProject) {
            const updated = { ...savedProject, _gallerySpace: "official", _officialSource: "cloud" };
            OFFICIAL_GALLERY_PROJECTS = OFFICIAL_GALLERY_PROJECTS.filter(project =>
                String(project.id) !== String(updated.id)
            );
            OFFICIAL_GALLERY_PROJECTS.unshift(updated);
            selectedHomeProject = null;
            homeScreen?.classList.add("show");
            activeGallerySpace = "official";
            try { localStorage.setItem(GALLERY_SPACE_STORAGE_KEY, "official"); } catch (_) {}
            updateGallerySpaceUI();
            renderHomeProjects();
            renderManagementTable();
            showProjectPreview(updated);
        } else {
            homeScreen?.classList.add("show");
            activeGallerySpace = "official";
            try { localStorage.setItem(GALLERY_SPACE_STORAGE_KEY, "official"); } catch (_) {}
            updateGallerySpaceUI();
            renderHomeProjects();
            renderManagementTable();
            if (session.sourceProject) {
                showProjectPreview(session.sourceProject);
            } else {
                selectedHomeProject = null;
                closeProjectPreview();
            }
        }
        updateHomeButtonLabel();
    }

    function startOfficialEdit(project) {
        if (!isCurrentUserOfficialPublisher()) {
            showToast("Only an authorized Official Publisher can edit Official icons.", "error");
            return;
        }
        if (!window.IconMakerSupabase?.getSession?.()) {
            window.IconMakerSupabase?.openAuthModal?.();
            return;
        }
        if (!project?.data || !project.id) {
            showToast("This Official icon does not contain editable project data.", "error");
            return;
        }
        if (officialEditSession) {
            showToast("Finish or cancel the current Official edit first.", "info");
            return;
        }

        saveProjectToBrowser();
        const managerSnapshot = structuredClone(projectManager);
        const workingProject = structuredClone(project);
        delete workingProject._gallerySpace;
        delete workingProject._officialSource;
        delete workingProject._cloudUpdatedAt;
        projectManager.projects = projectManager.projects.filter(item =>
            String(item.id) !== String(workingProject.id)
        );
        projectManager.projects.push(workingProject);
        const previousActiveProjectId = managerSnapshot.activeProjectId;
        projectManager.activeProjectId = workingProject.id;
        officialEditSession = {
            sourceProject: structuredClone(project),
            managerSnapshot,
            previousActiveProjectId,
            workingProject
        };

        if (!restoreProjectFromBrowser()) {
            finishOfficialEdit(null);
            showToast("Could not load this Official icon into the editor.", "error");
            return;
        }
        resetProjectHistory();
        updateActiveProjectNameDisplay();
        ensureOfficialEditorBar();
        closeProjectPreview();
        openIconEditor();
        showToast(`Editing Official icon: ${project.name || "Untitled"}`, "info");
    }

    async function publishPrivateProjectToOfficial(project) {
        if (!isCurrentUserOfficialPublisher()) {
            showToast("Only an authorized Official Publisher can publish to the Official Library.", "error");
            return;
        }
        if (!project?.id || !project.data || project.status !== "finished") {
            showToast("Only finished icons with saved project data can be published.", "error");
            return;
        }
        const confirmed = await showAppDialog({
            title: "Publish to Official Library?",
            message: `"${project.name || "Untitled icon"}" will become visible to everyone as a read-only Official icon. You can update it later as a publisher.`,
            confirmText: "Publish icon"
        });
        if (!confirmed.confirmed) return;

        if (!Array.isArray(project.data.shapes)) {
            showToast("This icon has no valid editable drawing data and cannot be published.", "error");
            return;
        }

        const safePublishShapes = sanitizeProjectShapesForUse(project.data.shapes);
        if (safePublishShapes.length !== project.data.shapes.length) {
            showToast("This icon contains unsupported or unsafe drawing data and cannot be published.", "error");
            return;
        }

        const safeProject = {
            ...project,
            data: { ...project.data, shapes: safePublishShapes }
        };

        try {
            const published = await window.IconMakerSupabase.saveOfficialProject(safeProject);
            showToast(`"${published.name || project.name || "Icon"}" is now in the Official Library.`, "success");
            setGallerySpace("official");
            showProjectPreview(published);
        } catch (error) {
            console.error("Official publish failed:", error);
            showToast(error?.message || "Could not publish this icon.", "error");
        }
    }

    function showProjectPreview(project) {
        if (!project || !projectDetails) return;

        // Clicking the already-selected gallery tile closes the bottom bar.
        if (
            selectedHomeProject &&
            String(selectedHomeProject.id) === String(project.id)
        ) {
            closeProjectPreview();
            return;
        }

        selectedHomeProject = project;
        projectDetails.classList.remove("expanded");
        projectCategoryListExpanded = false;
        projectSearchTermsExpanded = false;
        updateHomeProjectSelection();
        if (projectRelated) {
            projectRelated.hidden = true;
            projectRelated.classList.remove("mobile-visible");
        }
        projectDetails?.classList.remove("mobile-related-view");
        if (relatedBackButton) relatedBackButton.hidden = true;

        if (projectName) projectName.textContent = project.name || "Untitled icon";
        const isOfficialProject = (project._gallerySpace || activeGallerySpace) === "official";
        const canPublishOfficial = isCurrentUserOfficialPublisher();
        if (projectDeleteButton) {
            projectDeleteButton.hidden = isOfficialProject && !canPublishOfficial;
            projectDeleteButton.title = isOfficialProject
                ? "Delete this Official icon"
                : "Delete this Private icon";
        }
        if (projectEditButton) {
            const canEdit = !isOfficialProject || canPublishOfficial;
            projectEditButton.disabled = !canEdit;
            projectEditButton.textContent = canEdit
                ? (isOfficialProject ? "Edit Official" : "Edit")
                : "Read only";
            projectEditButton.title = !canEdit
                ? "Official icons are read-only. Use Remix to create a Private copy."
                : (isOfficialProject ? "Edit this published Official icon" : "Edit this Private icon");
            projectEditButton.setAttribute("aria-label", projectEditButton.textContent);
        }
        let publishButton = document.getElementById("project-publish-official-button");
        if (!publishButton && projectEditButton?.parentElement) {
            publishButton = document.createElement("button");
            publishButton.type = "button";
            publishButton.id = "project-publish-official-button";
            publishButton.className = "project-publish-official-button";
            publishButton.textContent = "Publish to Official";
            publishButton.addEventListener("click", () => {
                if (selectedHomeProject) publishPrivateProjectToOfficial(selectedHomeProject);
            });
            projectEditButton.insertAdjacentElement("afterend", publishButton);
        }
        if (publishButton) {
            publishButton.hidden = !canPublishOfficial || isOfficialProject;
            publishButton.disabled = project.status !== "finished" || !project.data;
            publishButton.title = publishButton.disabled
                ? "Only finished icons with saved project data can be published."
                : "Publish this icon to the shared Official Library";
        }
        renderProjectCategoryBadges(project);
        ensureProjectCategoryEditor();
        if (projectDateBadge) projectDateBadge.textContent = `Saved ${new Date(project.savedAt).toLocaleDateString()}`;

        const globalStroke = Number(globalStrokeWidth?.value) || 2;

        if (previewStrokeWidth) {
            previewStrokeWidth.value = globalStroke;
        }

        if (previewStrokeValue) {
            previewStrokeValue.textContent = globalStroke.toFixed(1);
        }

        if (projectPreviewImage) {
            projectPreviewImage.src = getPreviewSVG(project, globalStroke);
        }

        recordGalleryProjectOpen(project);
        if (projectFavoriteBtn) {
            const isFavorite = isGalleryProjectFavorite(project);
            projectFavoriteBtn.classList.toggle("active", isFavorite);
            projectFavoriteBtn.innerHTML = isFavorite ? "★" : "☆";
        }

        // Render search terms as a single row with an expandable overflow control.
        renderProjectSearchTerms(project);

        if (projectMoreSearchButton) {
            projectMoreSearchButton.title = `More icons with "${project.name}" in their name`;
        }

        renderRelatedProjects(project);

        projectDetails.classList.add("show");
        projectDetails.setAttribute("aria-hidden", "false");
    }

    window.addEventListener("resize", () => {
        if (selectedHomeProject && projectDetails?.classList.contains("show")) {
            renderProjectSearchTerms(selectedHomeProject);
        }
    });

    function closeProjectPreview() {
        projectDetails?.classList.remove("show", "expanded");
        projectDetails?.setAttribute("aria-hidden", "true");

        if (projectRelated) {
            projectRelated.hidden = true;
            projectRelated.classList.remove("mobile-visible");
        }
        projectDetails?.classList.remove("mobile-related-view");
        if (relatedBackButton) relatedBackButton.hidden = true;

        selectedHomeProject = null;
        updateHomeProjectSelection();
    }

    document.getElementById("project-global-preview-button")?.addEventListener("click", () => {
        const sidebarScroll = document.querySelector(".sidebar-scroll-area");
        const globalPreview = document.querySelector(".sidebar-customization");
        if (!sidebarScroll || !globalPreview) return;
        sidebarScroll.scrollTo({ top: 0, behavior: "smooth" });
        globalPreview.classList.add("global-preview-focus");
        window.setTimeout(() => globalPreview.classList.remove("global-preview-focus"), 900);
    });

    projectDetailsClose?.addEventListener("click", closeProjectPreview);
    // Move drawer upward and reveal related icons
    projectMoreSearchButton?.addEventListener("click", () => {
        if (!selectedHomeProject || !projectDetails || !projectRelated) return;

        projectRelated.hidden = false;

        if (window.matchMedia("(max-width: 760px)").matches) {
            // The compact drawer cannot show the preview and related grid together.
            // Switch its content area instead of expanding the fixed-height sheet.
            projectRelated.classList.add("mobile-visible");
            projectDetails.classList.add("mobile-related-view");
            if (relatedBackButton) relatedBackButton.hidden = false;
            return;
        }

        projectDetails.classList.add("expanded");
    });

    relatedBackButton?.addEventListener("click", () => {
        if (!projectRelated || !projectDetails) return;
        projectRelated.hidden = true;
        projectRelated.classList.remove("mobile-visible");
        projectDetails.classList.remove("mobile-related-view");
        relatedBackButton.hidden = true;
    });
    // Export the currently previewed icon
    document.getElementById("project-export-button")?.addEventListener("click", () => {
        topbarExportBtn?.click();
    });

    projectFavoriteBtn?.addEventListener("click", () => {
        if (!selectedHomeProject) return;
        const isFavorite = !isGalleryProjectFavorite(selectedHomeProject);
        setGalleryProjectFavorite(selectedHomeProject, isFavorite);
        projectFavoriteBtn.classList.toggle("active", isFavorite);
        projectFavoriteBtn.innerHTML = isFavorite ? "★" : "☆";
        renderHomeProjects();
    });

    projectEditButton?.addEventListener("click", () => {
        if (!selectedHomeProject) return;
        if ((selectedHomeProject._gallerySpace || activeGallerySpace) === "official") {
            if (!isCurrentUserOfficialPublisher()) {
                showToast("Official icons are read-only. Use Remix to create a Private copy.", "info");
                return;
            }
            startOfficialEdit(selectedHomeProject);
            return;
        }
        const id = selectedHomeProject.id;
        const success = switchProject(id);
        if (success) {
            closeProjectPreview();
            openIconEditor();
        }
    });

    projectRemixButton?.addEventListener("click", () => {
        if (!selectedHomeProject) return;
        if (!window.IconMakerSupabase?.getSession?.()) {
            window.IconMakerSupabase?.openAuthModal?.();
            showToast("Sign in to save a Remix to your Private Library.", "info");
            return;
        }

        if (
            projectManager.activeProjectId &&
            projectManager.projects.some(p => p.id === projectManager.activeProjectId)
        ) {
            saveProjectToBrowser();
        }
        // Remix from the selected space's actual project object. Official
        // projects are not required to exist in the Private project manager.
        const sourceProject = selectedHomeProject;
        if (!sourceProject?.data) {
            showToast("Original icon data missing", "error");
            return;
        }

        const copiedData = structuredClone(sourceProject.data);
        const baseName = `${sourceProject.name || "Untitled"} (Remix)`;
        let remixName = baseName;
        let c = 2;

        while (projectManager.projects.some(p => p.name.toLowerCase() === remixName.toLowerCase())) {
            remixName = `${baseName} ${c++}`;
        }

        const remix = createProject(copiedData);
        remix.name = remixName;
        remix.manualCategories = Array.isArray(sourceProject.manualCategories) ? [...sourceProject.manualCategories] : null;
        remix.autoCategories = [...getProjectCategories(sourceProject)];
        remix.categories = [...getProjectCategories(sourceProject)];
        remix.categorySource = sourceProject.categorySource || "automatic";
        remix.category = remix.categories[0] || "Uncategorized";
        remix.searchTerms = [...getProjectSearchTerms(sourceProject)];
        remix.remixedFrom = sourceProject.id;

        projectManager.projects.push(remix);
        saveProjectManager();

        const success = switchProject(remix.id, false);

        if (!success) {
            showToast("Remix created, but could not load into editor", "error");
            return;
        }

        closeProjectPreview();
        openIconEditor();
        showToast(`Remixed as "${remixName}"`, "success");
    });

    async function deleteOfficialProjectFromLibrary(project) {
        if (!project || !isCurrentUserOfficialPublisher()) return;
        const name = project.name || "Untitled icon";
        const decision = await showAppDialog({
            title: "Delete Official icon?",
            message: `Permanently delete "${name}" from the shared Official Library? This affects every user.`,
            confirmText: "Delete",
            danger: true
        });
        if (!decision.confirmed) return;

        try {
            if (!window.IconMakerSupabase?.deleteOfficialProject) {
                throw new Error("Official Library deletion is unavailable. Refresh and try again.");
            }
            await window.IconMakerSupabase.deleteOfficialProject(project.id);
            OFFICIAL_GALLERY_PROJECTS = OFFICIAL_GALLERY_PROJECTS.filter(item =>
                String(item.id) !== String(project.id)
            );
            if (selectedHomeProject && String(selectedHomeProject.id) === String(project.id)) {
                closeProjectPreview();
            }
            renderHomeProjects();
            renderManagementTable();
            updateProjectCounters();
            showToast(`Deleted "${name}" from the Official Library.`, "success");
        } catch (error) {
            console.error("Official Library delete failed:", error);
            showToast(error?.message || "Could not delete this Official icon.", "error");
        }
    }

    projectDeleteButton?.addEventListener("click", async () => {
        if (!selectedHomeProject) return;
        const space = selectedHomeProject._gallerySpace || activeGallerySpace;
        if (space === "official") {
            if (!isCurrentUserOfficialPublisher()) return;
            await deleteOfficialProjectFromLibrary(selectedHomeProject);
            return;
        }

        const name = selectedHomeProject.name || "Untitled icon";
        const decision = await showAppDialog({ title: "Delete icon?", message: `Are you sure you want to delete "${name}"?`, confirmText: "Delete", danger: true });
        if (!decision.confirmed) return;

        projectManager.projects = projectManager.projects.filter(p => p.id !== selectedHomeProject.id);
        saveProjectManager();
        window.IconMakerSupabase?.deletePrivateProject?.(selectedHomeProject.id).catch(error => console.error("Cloud delete failed:", error));
        closeProjectPreview();
        renderHomeProjects();
        renderManagementTable();
        updateProjectCounters();
        showToast(`Deleted "${name}"`, "info");
    });



    function renderRelatedProjects(project) {
        if (!relatedProjectGrid) return;
        relatedProjectGrid.innerHTML = "";

        const terms = getProjectSearchTerms(project).map(t => t.toLowerCase());
        const relatedSource = (project._gallerySpace || activeGallerySpace) === "official"
            ? OFFICIAL_GALLERY_PROJECTS
            : projectManager.projects;
        const related = relatedSource.filter(p => {
            if (p.status !== "finished" || p.id === project.id) return false;
            const pTerms = getProjectSearchTerms(p).map(t => t.toLowerCase());
            return terms.some(t => pTerms.includes(t) || (p.name && p.name.toLowerCase().includes(t)));
        });

        if (relatedHeadingText) relatedHeadingText.textContent = `Related to "${project.name}"`;
        if (relatedCount) relatedCount.textContent = `${related.length} icons`;

        if (related.length === 0) {
            relatedProjectGrid.innerHTML = `<p class="related-empty">No other icons match these terms.</p>`;
            return;
        }

        related.forEach(item => {
            const card = document.createElement("button");
            card.className = "related-project-card";
            card.type = "button";

            const safeThumbnail = sanitizeSVGPreview(item.thumbnail);
            if (safeThumbnail) {
                const img = document.createElement("img");
                img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeThumbnail)}`;
                img.alt = item.name || "Related icon";
                card.appendChild(img);
            }
            const span = document.createElement("span");
            span.textContent = item.name || "Untitled";
            card.appendChild(span);

            card.addEventListener("click", () => showProjectPreview(item));
            relatedProjectGrid.appendChild(card);
        });
    }


    function updateHomeButtonLabel() {
        if (!homeButton) return;

        const isGallery = homeScreen?.classList.contains("show");

        const galleryIcon = `
        <svg width="14" height="14" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="2">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
    `;

        const editorIcon = `
        <svg xmlns="http://www.w3.org/2000/svg"
            width="14" height="14" viewBox="0 0 24 24"
            fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round">
            <path d="M10.584 21H5a2 2 0 01-2-2v-9a2 2 0 01.709-1.527l7-6a2 2 0 012.582 0l7 6A2 2 0 0121 10.001v.583" />
            <path d="M14 12H10a1 1 0 00-1 1v8" />
            <path d="m14.305 19.53.923-.382" />
            <path d="m15.229 16.852-.924-.383" />
            <path d="m16.852 15.228-.383-.923" />
            <path d="m16.852 20.773-.383.924" />
            <path d="m19.148 15.228.383-.923" />
            <path d="m19.53 21.697-.382-.924" />
            <path d="m20.773 16.852.922-.383" />
            <path d="m20.773 19.148.922.383" />
            <circle cx="18" cy="18" r="3" />
        </svg>
    `;

        homeButton.innerHTML = isGallery
            ? `${editorIcon}<span>Editor</span>`
            : `${galleryIcon}<span>Gallery</span>`;

        homeButton.title = isGallery
            ? "Return to Icon Editor"
            : "Open Icon Gallery";
    }


    function openIconEditor() {
        homeScreen?.classList.remove("show");
        updateHomeButtonLabel();
    }

    // ========================================================================
    // 20. SIDEBAR NAVIGATION: GALLERY, ALL PROJECTS, PREFERENCES
    // ========================================================================
    gallerySpaceToggle?.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        setGallerySpace(activeGallerySpace === "private" ? "official" : "private");
    });

    gallerySpaceToggle?.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        setGallerySpace(activeGallerySpace === "private" ? "official" : "private");
    });

    function switchHomeView(viewName) {
    sidebarOptions.forEach(opt => {
            opt.classList.toggle("active", opt.dataset.homeView === viewName);
        });

        Object.keys(homeViewSections).forEach(name => {
            const section = homeViewSections[name];
            if (!section) return;
            const isActiveView = name === viewName;
            section.style.display = isActiveView ? "flex" : "none";
            section.classList.toggle("active", isActiveView);
        });

        if (viewName === "projects") {
            renderManagementTable();
        } else if (viewName === "gallery") {
            renderHomeProjects();
        } else if (viewName === "icon-library") {
            renderIconLibrary();
        }
        updateIconLibraryMultiSelectionUI();
    }

    sidebarOptions.forEach(opt => {
        opt.addEventListener("click", () => {
            const view = opt.dataset.homeView;
            if (view) switchHomeView(view);
            if (window.matchMedia("(max-width: 760px)").matches) {
                setMobileSidebarOpen(false);
            }
        });
    });

    updateGallerySpaceUI();

    function renderManagementTable() {
        const spaceProjects = activeGallerySpace === "official"
            ? OFFICIAL_GALLERY_PROJECTS
            : projectManager.projects;
        const finished = spaceProjects.filter(p => p.status === "finished");
        const unfinished = activeGallerySpace === "official"
            ? []
            : spaceProjects.filter(p => p.status === "unfinished");

        if (managerFinishedCount) managerFinishedCount.textContent = finished.length;
        if (managerUnfinishedCount) managerUnfinishedCount.textContent = unfinished.length;

        function createProjectManagerCard(project, isFinished) {
            const isOfficialProject = activeGallerySpace === "official";
            const card = document.createElement("div");
            card.className = "management-project-card";
            card.dataset.id = project.id;

            const preview = document.createElement("div");
            preview.className = "management-card-preview";
            if (project.thumbnail) {
                preview.innerHTML = sanitizeSVGPreview(project.thumbnail) || "";
            } else {
                preview.textContent = "✦";
            }

            const info = document.createElement("div");
            info.className = "management-card-info";

            const name = document.createElement("h4");
            name.className = "management-card-name";
            name.textContent = project.name || "Untitled";

            const meta = document.createElement("p");
            meta.className = "management-card-meta";
            meta.textContent = `${getProjectCategories(project).join(", ")} • ${new Date(project.savedAt).toLocaleDateString()}`;

            info.appendChild(name);
            info.appendChild(meta);

            const actions = document.createElement("div");
            actions.className = "management-card-actions";

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "btn btn-sm btn-secondary";
            const canEditProject = !isOfficialProject || isCurrentUserOfficialPublisher();
            editBtn.textContent = canEditProject ? (isOfficialProject ? "Edit Official" : "Edit") : "Read only";
            editBtn.disabled = !canEditProject;
            if (!canEditProject) {
                editBtn.title = "Official icons are read-only for regular accounts.";
            } else if (isOfficialProject) {
                editBtn.title = "Edit this published Official icon";
                editBtn.addEventListener("click", () => startOfficialEdit(project));
            } else {
                editBtn.addEventListener("click", () => {
                    const success = switchProject(project.id);
                    if (success) openIconEditor();
                });
            }

            const canDeleteProject = !isOfficialProject || isCurrentUserOfficialPublisher();
            if (canDeleteProject) {
                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "btn btn-sm btn-danger";
                delBtn.textContent = "Delete";
                delBtn.addEventListener("click", async () => {
                    if (isOfficialProject) {
                        await deleteOfficialProjectFromLibrary(project);
                        return;
                    }
                    if (isFinished) {
                        if (deleteConfirmModal && deleteTargetProjectName && deleteConfirmBtn && deleteCancelBtn) {
                            deleteTargetProjectName.textContent = project.name || "this icon";
                            deleteConfirmModal.style.display = "flex";
                            deleteConfirmModal.classList.add("show");

                            deleteConfirmBtn.onclick = () => {
                                deleteConfirmModal.style.display = "none";
                                deleteConfirmModal.classList.remove("show");
                                projectManager.projects = projectManager.projects.filter(p => p.id !== project.id);
                                saveProjectManager();
                                window.IconMakerSupabase?.deletePrivateProject?.(project.id).catch(error => console.error("Cloud delete failed:", error));
                                renderManagementTable();
                                renderHomeProjects();
                                renderUnfinishedProjects();
                                showToast(`Deleted "${project.name}"`, "info");
                            };

                            deleteCancelBtn.onclick = () => {
                                deleteConfirmModal.style.display = "none";
                                deleteConfirmModal.classList.remove("show");
                            };
                        } else {
                            const decision = await showAppDialog({ title: "Delete finished icon?", message: `Permanently delete finished icon "${project.name}"?`, confirmText: "Delete", danger: true });
                            if (decision.confirmed) {
                                projectManager.projects = projectManager.projects.filter(p => p.id !== project.id);
                                saveProjectManager();
                                window.IconMakerSupabase?.deletePrivateProject?.(project.id).catch(error => console.error("Cloud delete failed:", error));
                                renderManagementTable();
                                renderHomeProjects();
                                renderUnfinishedProjects();
                                showToast(`Deleted "${project.name}"`, "info");
                            }
                        }
                    } else {
                        projectManager.projects = projectManager.projects.filter(p => p.id !== project.id);
                        saveProjectManager();
                        window.IconMakerSupabase?.deletePrivateProject?.(project.id).catch(error => console.error("Cloud delete failed:", error));
                        renderManagementTable();
                        renderHomeProjects();
                        renderUnfinishedProjects();
                        showToast("Draft deleted", "info");
                    }
                });
                actions.appendChild(delBtn);
            }

            actions.appendChild(editBtn);

            card.appendChild(preview);
            card.appendChild(info);
            card.appendChild(actions);

            return card;
        }

        if (finishedProjectGrid) {
            finishedProjectGrid.innerHTML = "";
            if (finished.length === 0) {
                finishedProjectGrid.innerHTML = `<p class="management-empty-msg">No finished icons yet.</p>`;
            } else {
                finished.forEach(p => finishedProjectGrid.appendChild(createProjectManagerCard(p, true)));
            }
        }

        if (unfinishedProjectGrid) {
            unfinishedProjectGrid.innerHTML = "";
            if (unfinished.length === 0) {
                unfinishedProjectGrid.innerHTML = `<p class="management-empty-msg">No unfinished drafts.</p>`;
            } else {
                unfinished.forEach(p => unfinishedProjectGrid.appendChild(createProjectManagerCard(p, false)));
            }
        }
    }

    managerNewIconBtn?.addEventListener("click", () => {
        startNewProjectInActiveGallery();
    });

    // Preferences Actions
    settingsBackupBtn?.addEventListener("click", downloadProjectFile);
    // Use the same validated, rollback-safe importer as File > Restore Projects.
    settingsImportBackupBtn?.addEventListener("click", () => importProjectFileInput?.click());
    settingsClearAllBtn?.addEventListener("click", async () => {
        const decision = await showAppDialog({ title: "Clear all data?", message: "This will clear all saved icons and preferences from this browser. This cannot be undone.", confirmText: "Clear all", danger: true });
        if (!decision.confirmed) return;
        localStorage.clear();
        location.reload();
    });

    // ========================================================================
    // 21. FINISH PROJECT DIALOG
    // ========================================================================

   let finishCategoryManuallyChanged = false;

finishProjectButton?.addEventListener("click", () => {
    if (!finishModal) return;

    const activeProject = projectManager.projects.find(
        p => p.id === projectManager.activeProjectId
    );

    finishIconName.value = activeProject?.name || "";

    finishCategoryManuallyChanged = false;

    const savedCategories = getProjectCategories(activeProject);
    finishCategoryManuallyChanged = Array.isArray(activeProject?.manualCategories) &&
        activeProject.manualCategories.length > 0;
    populateFinishCategories(savedCategories);

    const savedColorOption = activeProject?.finishStrokeColor || "original";

    const colorRadio = document.querySelector(
        `input[name="finish-style-choice"][value="${savedColorOption}"]`
    );

    if (colorRadio) colorRadio.checked = true;

    finishModal.classList.add("show");
    finishIconName.focus();
});

// Update automatic suggestions when the icon name changes.
finishIconName?.addEventListener("input", () => {
    if (finishCategoryManuallyChanged) return;
    populateFinishCategories(detectIconCategories(finishIconName.value));
});

// Any manual checkbox change takes priority.
finishIconCategory?.addEventListener("change", event => {
    if (event.target.matches('input[type="checkbox"]')) {
        finishCategoryManuallyChanged = true;
    }
});

// Add a custom category.
document.getElementById("add-custom-category")?.addEventListener("click", async () => {
    const response = await showAppDialog({ title: "Add category", message: "Enter a name for the new category.", input: true, confirmText: "Add" });
    if (!response.confirmed) return;
    const categoryName = response.value;

    if (!saveCustomCategory(categoryName)) {
        showToast("Category is empty or already exists.", "error");
        return;
    }

    const selectedCategories = getSelectedFinishCategories();
    selectedCategories.push(categoryName.trim());

    populateFinishCategories(selectedCategories);
    finishCategoryManuallyChanged = true;

    showToast("Custom category added successfully!", "success");
});



    finishCancel?.addEventListener("click", () => {
        finishModal.classList.remove("show");
    });

    finishConfirm?.addEventListener("click", async () => {
        const name = finishIconName.value.trim();
        if (!name) {
            finishIconName.focus();
            finishIconName.placeholder = "Please enter an icon name";
            return;
        }

        const duplicate = findDuplicateFinishedIconName(name, projectManager.activeProjectId, activeGallerySpace);
        if (duplicate) {
            showToast('An icon named "' + duplicate.name + '" already exists. Choose a different name.', "error");
            finishIconName.focus();
            finishIconName.select();
            return;
        }

        const colorOption = document.querySelector(
            'input[name="finish-style-choice"]:checked'
        )?.value || "original";

        saveProjectToBrowser();

        const activeProject = projectManager.projects.find(
            p => p.id === projectManager.activeProjectId
        );

        if (!activeProject) return;

const selectedCategories = getSelectedFinishCategories();

if (selectedCategories.length === 0) {
    showToast("Please select at least one category.", "error");
    return;
}

activeProject.name = name;

if (finishCategoryManuallyChanged) {
    setProjectManualCategories(activeProject, selectedCategories);
} else {
    activeProject.manualCategories = null;
    refreshProjectAutomaticCategories(activeProject);
}
        activeProject.finishStrokeColor = colorOption;
        activeProject.thumbnail = generateSVG(
            colorOption === "white" ? "white" : "original"
        );
        activeProject.status = "finished";
        activeProject.savedAt = new Date().toISOString();

        if (officialEditSession) {
            const safeShapes = sanitizeProjectShapesForUse(activeProject.data?.shapes);
            if (!Array.isArray(activeProject.data?.shapes) ||
                safeShapes.length !== activeProject.data.shapes.length) {
                showToast("This icon contains unsupported or unsafe drawing data and cannot be saved to Official.", "error");
                return;
            }

            activeProject.data = { ...activeProject.data, shapes: safeShapes };
            officialEditSession.workingProject = activeProject;
            try {
                const saved = await window.IconMakerSupabase.saveOfficialProject(activeProject);
                finishModal.classList.remove("show");
                finishOfficialEdit(saved);
                showToast(`Finished icon "${saved.name || name}" saved to the Official Gallery!`, "success");
            } catch (error) {
                console.error("Could not save finished Official icon:", error);
                showToast(error?.message || "Could not save this icon to the Official Gallery.", "error");
            }
            return;
        }

        // Private editor sessions always remain in the user's Private Gallery.
        if (saveProjectManager() === false) {
            showToast("Could not save this icon. Your previous project data was preserved.", "error");
            return;
        }
        renderHomeProjects();
        renderUnfinishedProjects();
        renderManagementTable();
        updateActiveProjectNameDisplay();

        finishModal.classList.remove("show");
        homeScreen.classList.add("show");
        updateHomeButtonLabel();
        showToast(`Finished icon "${name}" saved to your Private Gallery!`, "success");
    });

    finishIconName?.addEventListener("keydown", e => {
        if (e.key === "Enter") finishConfirm.click();
    });

    // ========================================================================
    // 22. MENU, TOPBAR, FILE IMPORT & BACKUP
    // ========================================================================
    saveProjectButton?.addEventListener("click", () => {
        if (officialEditSession) {
            document.querySelector("#official-editor-bar [data-official-save]")?.click();
            return;
        }
        if (saveProjectToBrowser() !== false) {
            showToast("Project saved", "success");
        }
    });

    // Reuse the existing editor actions from the home-page topbar.
    homeSaveProjectButton?.addEventListener("click", () => saveProjectButton?.click());
    homeFinishProjectButton?.addEventListener("click", () => finishProjectButton?.click());

    newProjectButton?.addEventListener("click", () => {
        startNewProjectInActiveGallery();
        fileDropdown?.classList.remove("show");
    });

    mobileNewIconButton?.addEventListener("click", () => {
        startNewProjectInActiveGallery();
    });

    exportProjectJsonBtn?.addEventListener("click", () => {
        downloadProjectFile();
        fileDropdown?.classList.remove("show");
    });

    importProjectJsonBtn?.addEventListener("click", () => {
        importProjectFileInput?.click();
        fileDropdown?.classList.remove("show");
    });

    importProjectFileInput?.addEventListener("change", event => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = e => {
            try {
                const parsed = JSON.parse(e.target.result);
                let importedProjects = [];
                let requestedActiveId = null;
                let importedOfficialProjects = [];
                let hasOfficialBackupData = false;

                if (parsed.projectManager && Array.isArray(parsed.projectManager.projects)) {
                    importedProjects = parsed.projectManager.projects;
                    requestedActiveId = parsed.projectManager.activeProjectId || null;
                    hasOfficialBackupData = Array.isArray(parsed.officialGalleryProjects);
                    importedOfficialProjects = hasOfficialBackupData ? parsed.officialGalleryProjects : [];
                    if (hasOfficialBackupData && importedOfficialProjects.some(project =>
                        !project || typeof project !== "object" || Array.isArray(project) || project.status !== "finished"
                    )) {
                        throw new Error("Official Gallery backup contains an invalid project record.");
                    }
                } else if (Array.isArray(parsed.projects)) {
                    importedProjects = parsed.projects;
                    requestedActiveId = parsed.activeProjectId || null;
                    hasOfficialBackupData = Array.isArray(parsed.officialGalleryProjects);
                    importedOfficialProjects = hasOfficialBackupData ? parsed.officialGalleryProjects : [];
                    if (hasOfficialBackupData && importedOfficialProjects.some(project =>
                        !project || typeof project !== "object" || Array.isArray(project) || project.status !== "finished"
                    )) {
                        throw new Error("Official Gallery backup contains an invalid project record.");
                    }
                } else if (parsed.shapes && parsed.version) {
                    importedProjects = [createProject(parsed)];
                } else {
                    throw new Error("Unrecognized project file format.");
                }

                const isProjectRecoveryImport = projectStorageRecoveryRequired;
                const isOfficialRecoveryImport = officialGalleryRecoveryRequired;

                // Normal imports first save the current editor. During project
                // recovery, do not write the read-only fallback over damaged data.
                if (!isProjectRecoveryImport && saveProjectToBrowser() === false) {
                    showToast("Import cancelled because the current project could not be saved.", "error");
                    return;
                }

                const previousManager = structuredClone(projectManager);
                const previousOfficialProjects = structuredClone(OFFICIAL_GALLERY_PROJECTS);
                const previousPrivateStorage = localStorage.getItem(PROJECTS_STORAGE_KEY);
                const previousOfficialStorage = localStorage.getItem(OFFICIAL_GALLERY_STORAGE_KEY);

                let privateWriteSucceeded = false;
                let officialWriteSucceeded = false;
                try {
                    const privateResult = mergeImportedProjects(importedProjects, requestedActiveId);
                    const officialResult = mergeImportedOfficialProjects(
                        importedOfficialProjects,
                        isOfficialRecoveryImport && hasOfficialBackupData
                    );
                    officialWriteSucceeded = officialResult.persisted;
                    const totalAdded = privateResult.added.length + officialResult.added.length;

                    if (!totalAdded) {
                        const skippedNames = privateResult.skippedDuplicateNames + officialResult.skippedDuplicateNames;
                        const skippedIds = privateResult.skippedDuplicateIds + officialResult.skippedDuplicateIds;
                        const reasons = [];
                        if (skippedNames) reasons.push(skippedNames + " duplicate icon name(s)");
                        if (skippedIds) reasons.push(skippedIds + " already-imported project(s)");
                        showToast(reasons.length
                            ? "Nothing imported: " + reasons.join(" and ") + " were skipped."
                            : "No valid new projects were found in this backup.", "error");
                        return;
                    }

                    const privateSaved = privateResult.added.length
                        ? saveProjectManager(isProjectRecoveryImport)
                        : true;
                    privateWriteSucceeded = privateResult.added.length > 0 && privateSaved;
                    if (!privateSaved || !officialResult.saved) {
                        throw new Error("One or more Gallery collections could not be saved.");
                    }
                    if (isProjectRecoveryImport && privateWriteSucceeded) {
                        projectStorageRecoveryRequired = false;
                    }
                    if (isOfficialRecoveryImport && officialWriteSucceeded) {
                        officialGalleryRecoveryRequired = false;
                    }

                    restoreProjectFromBrowser();
                    renderHomeProjects();
                    renderUnfinishedProjects();
                    renderManagementTable();

                    const skipped = privateResult.skippedDuplicateNames + privateResult.skippedDuplicateIds
                        + officialResult.skippedDuplicateNames + officialResult.skippedDuplicateIds;
                    showToast(
                        "Imported " + totalAdded + " project(s) into their original Gallery spaces." +
                        (skipped ? " Skipped " + skipped + " duplicate(s)." : ""),
                        "success"
                    );
                } catch (importError) {
                    projectManager = previousManager;
                    OFFICIAL_GALLERY_PROJECTS = previousOfficialProjects;
                    if (isProjectRecoveryImport) projectStorageRecoveryRequired = true;
                    if (isOfficialRecoveryImport) officialGalleryRecoveryRequired = true;
                    try {
                        if (privateWriteSucceeded) {
                            if (previousPrivateStorage === null) localStorage.removeItem(PROJECTS_STORAGE_KEY);
                            else localStorage.setItem(PROJECTS_STORAGE_KEY, previousPrivateStorage);
                        }
                        if (officialWriteSucceeded) {
                            if (previousOfficialStorage === null) localStorage.removeItem(OFFICIAL_GALLERY_STORAGE_KEY);
                            else localStorage.setItem(OFFICIAL_GALLERY_STORAGE_KEY, previousOfficialStorage);
                        }
                    } catch (rollbackError) {
                        projectStorageRecoveryRequired = true;
                        console.error("Backup import rollback failed; further project writes are blocked:", rollbackError);
                    }
                    console.error("Backup import was rolled back:", importError);
                    showToast("Import failed. Your previous Gallery data was restored.", "error");
                }
            } catch (error) {
                console.error("Import failed:", error);
                showToast("Invalid or unreadable project backup", "error");
            } finally {
                event.target.value = "";
            }
        };
        reader.readAsText(file);
    });

    fileMenuButton?.addEventListener("click", e => {
        e.stopPropagation();

        if (fileDropdown) {
            if (window.matchMedia("(max-width: 760px)").matches) {
                // Move the menu out of the topbar stacking/overflow context.
                if (fileDropdown.parentElement !== document.body) {
                    document.body.appendChild(fileDropdown);
                }

                const buttonRect = fileMenuButton.getBoundingClientRect();
                const menuWidth = Math.min(260, window.innerWidth - 16);
                const left = Math.max(8, Math.min(buttonRect.left, window.innerWidth - menuWidth - 8));
                fileDropdown.style.top = `${buttonRect.bottom + 8}px`;
                fileDropdown.style.left = `${left}px`;
            } else if (fileDropdown.parentElement !== document.querySelector(".file-menu-wrapper")) {
                document.querySelector(".file-menu-wrapper")?.appendChild(fileDropdown);
                fileDropdown.style.removeProperty("top");
                fileDropdown.style.removeProperty("left");
            }

            fileDropdown.classList.toggle("show");
        }
    });

    document.addEventListener("click", e => {
        if (fileDropdown &&
            !e.target.closest(".file-menu-wrapper") &&
            !fileDropdown.contains(e.target)) {
            fileDropdown.classList.remove("show");
        }
    });

    homeButton?.addEventListener("click", () => {
        homeScreen.classList.toggle("show");
        updateHomeButtonLabel();
        if (homeScreen.classList.contains("show")) {
            renderHomeProjects();
        }
    });

    logoHomeButton?.addEventListener("click", () => {
        homeScreen.classList.add("show");
        updateHomeButtonLabel();
        renderHomeProjects();
    });

    // Create in the Gallery space currently being viewed; never silently cross-save.
    homeEditButton?.addEventListener("click", () => {
        closeProjectPreview();
        startNewProjectInActiveGallery();
    });

    function renderUnfinishedProjects() {
        const list = document.getElementById("unfinished-project-list");
        if (!list) return;

        const unfinished = projectManager.projects.filter(p => p.status === "unfinished" && p.id !== projectManager.activeProjectId);

        if (unfinished.length === 0) {
            list.innerHTML = `<p class="dropdown-empty">No unfinished Icons</p>`;
            return;
        }

        list.innerHTML = "";
        unfinished.forEach(project => {
            const btn = document.createElement("button");
            btn.textContent = project.name || "Untitled";
            btn.addEventListener("click", () => {
                switchProject(project.id);
                fileDropdown.classList.remove("show");
            });
            list.appendChild(btn);
        });
    }

    // ========================================================================
    // 23. CONTEXT MENU & SHORTCUTS HELP
    // ========================================================================
    workspace.addEventListener("contextmenu", event => {
        event.preventDefault();
        if (!canvasContextMenu) return;

        canvasContextMenu.style.left = `${event.clientX}px`;
        canvasContextMenu.style.top = `${event.clientY}px`;
        canvasContextMenu.style.display = "flex";
    });

    function hideContextMenu() {
        if (canvasContextMenu) canvasContextMenu.style.display = "none";
    }

    document.addEventListener("click", hideContextMenu);

    canvasContextMenu?.addEventListener("click", event => {
        const item = event.target.closest(".context-menu-item");
        if (!item) return;

        const act = item.dataset.context;
        if (act === "duplicate") duplicateSelectedShapes();
        else if (act === "copy") copySelectedShapes();
        else if (act === "paste") pasteCopiedShapes();
        else if (act === "flip-h") flipSelectedShapes("h");
        else if (act === "flip-v") flipSelectedShapes("v");
        else if (act === "bring-front") {
            if (selectedShape) {
                const idx = shapes.indexOf(selectedShape);
                if (idx !== -1) reorderShape(idx, 1);
            }
        } else if (act === "send-back") {
            if (selectedShape) {
                const idx = shapes.indexOf(selectedShape);
                if (idx !== -1) reorderShape(idx, -1);
            }
        } else if (act === "toggle-lock") {
            if (selectedShape) {
                const idx = shapes.indexOf(selectedShape);
                if (idx !== -1) toggleLayerLock(idx);
            }
        } else if (act === "delete") {
            deleteButton?.click();
        }

        hideContextMenu();
    });

    function copySelectedShapes() {
        const targets = selectedShapes.length ? selectedShapes : (selectedShape ? [selectedShape] : []);
        if (!targets.length) return;

        copiedShapes = targets.map(shape => {
            const data = {};
            Object.keys(shape).forEach(k => {
                if (!shapeDOMKeys.has(k)) data[k] = structuredClone(shape[k]);
            });
            return data;
        });

        showToast(`Copied ${copiedShapes.length} shape(s)`, "info");
    }

    function pasteCopiedShapes() {
        if (!copiedShapes.length) return;
        beginHistoryAction();

        const created = [];
        copiedShapes.forEach(data => {
            const moved = structuredClone(data);
            if (moved.type === "line") {
                moved.x1 += COPY_OFFSET; moved.x2 += COPY_OFFSET;
                moved.y1 += COPY_OFFSET; moved.y2 += COPY_OFFSET;
            } else if (
                moved.type === "curve" ||
                moved.type === "circle" ||
                moved.type === "ellipse"
            ) {
                moved.cx += COPY_OFFSET; moved.cy += COPY_OFFSET;
            } else if (moved.type === "rectangle") {
                moved.x += COPY_OFFSET; moved.y += COPY_OFFSET;
            } else if (moved.type === "path") {
                moved.points = (moved.points || []).map(p => ({ x: p.x + COPY_OFFSET, y: p.y + COPY_OFFSET }));
                moved.holes = (moved.holes || []).map(h => {
                    const pts = Array.isArray(h) ? h : h.points;
                    const mapped = (pts || []).map(p => ({ x: p.x + COPY_OFFSET, y: p.y + COPY_OFFSET }));
                    return Array.isArray(h) ? mapped : { ...h, points: mapped };
                });
            }
            const s = createShapeFromCopy(moved);
            if (s) created.push(s);
        });

        selectedShapes = created;
        selectedShape = created[0] || null;
        renderLayers();
        updateSVGSource();
        commitHistoryAction();
        showToast("Pasted shape(s)", "success");
    }

    shortcutsTriggerBtn?.addEventListener("click", () => {
        shortcutsModal?.classList.add("show");
    });

    shortcutsCloseBtn?.addEventListener("click", () => {
        shortcutsModal?.classList.remove("show");
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", event => {
        const isTyping = event.target.matches("input, textarea, select") || event.target.isContentEditable;
        if (isTyping) return;

        const ctrl = event.ctrlKey || event.metaKey;
        const key = event.key.toLowerCase();
        if (event.altKey && key === "s") {
            event.preventDefault();
            toggleSnapping();
            return;
        }

        if (event.key === "?") {
            shortcutsModal?.classList.toggle("show");
            return;
        }

        if (event.key === "Escape") {
            if (pathDrawing) {
                pathDrawing.preview.remove();
                pathDrawing = null;
                showToast("Path drawing cancelled", "info");
                return;
            }
            if (shortcutsModal?.classList.contains("show")) {
                shortcutsModal.classList.remove("show");
                return;
            }
            if (multiExportModal?.classList.contains("show")) {
                closeMultiExportModal();
                return;
            }
            if (exportModal?.classList.contains("show")) {
                exportModal.classList.remove("show");
                return;
            }
            if (finishModal?.classList.contains("show")) {
                finishModal.classList.remove("show");
                return;
            }
            if (selectedHomeProject) {
                closeProjectPreview();
                return;
            }
            selectShape(null);
            return;
        }

        if (event.key === "Enter" && pathDrawing) {
            event.preventDefault();
            finishPath();
            return;
        }

        if (ctrl && key === "s") {
            event.preventDefault();
            saveProjectToBrowser();
            showToast("Project saved", "success");
            return;
        }

        if (ctrl && key === "z" && !event.shiftKey) {
            event.preventDefault();
            undoAction();
            return;
        }

        if (ctrl && (key === "y" || (key === "z" && event.shiftKey))) {
            event.preventDefault();
            redoAction();
            return;
        }

        if (ctrl && key === "d") {
            event.preventDefault();
            if (selectedCustomAxisGroupId) duplicateCustomAxisGroup();
            else duplicateSelectedShapes();
            return;
        }

        if (ctrl && key === "c") {
            if (copyCustomAxisGroup()) { event.preventDefault(); return; }
            event.preventDefault();
            copySelectedShapes();
            return;
        }

        if (ctrl && key === "v") {
            event.preventDefault();
            if (!pasteCustomAxisGroup()) pasteCopiedShapes();
            return;
        }

        if (event.key === "Delete" || event.key === "Backspace") {
            if (deleteSelectedCustomAxisGroup()) { event.preventDefault(); return; }
            deleteButton?.click();
            return;
        }
    });

    // ========================================================================
    // 24. COLLAPSIBLE PANELS & WORKSPACE GUIDELINES TOGGLE
    // ========================================================================
    document.addEventListener("click", event => {
        const btn = event.target.closest(".collapse-btn");
        if (!btn) return;

        const section = btn.closest(".tools-panel, .properties-panel, .layers-panel, .svg, .measurement-panel");
        if (!section) return;

        // In compact layouts, the SVG Source X closes the entire anchored dropdown.
        // Desktop continues through the normal collapse/expand behavior below.
        if (
            btn.classList.contains("svg-source-close-btn") &&
            window.matchMedia("(max-width: 1190px)").matches
        ) {
            editorLayout?.classList.remove("svg-open");
            document.getElementById("svg-panel-toggle")?.setAttribute("aria-expanded", "false");
            return;
        }

        const content = section.querySelector(".collapse-content");
        if (!content) return;

        const willCollapse = !content.classList.contains("collapsed");
        content.classList.toggle("collapsed", willCollapse);
        btn.setAttribute("aria-expanded", String(!willCollapse));
        btn.title = willCollapse ? "Expand" : "Collapse";
    });

    // Responsive editor side panels: preserve the existing drawing/editor logic.

    // Auto-hide every scrollable region in the app, including dynamically
    // created dropdowns, dialogs, gallery sections, and editor panels.
    const appScrollbarTimers = new WeakMap();

    document.addEventListener("scroll", event => {
        const scroller = event.target;
        if (!(scroller instanceof HTMLElement)) return;

        const styles = window.getComputedStyle(scroller);
        const allowsScroll = value => value === "auto" || value === "scroll" || value === "overlay";
        const canScrollX = allowsScroll(styles.overflowX) && scroller.scrollWidth > scroller.clientWidth + 1;
        const canScrollY = allowsScroll(styles.overflowY) && scroller.scrollHeight > scroller.clientHeight + 1;
        if (!canScrollX && !canScrollY) return;

        scroller.classList.add("scrollbar-auto-hide", "scrollbar-active");

        const previousTimer = appScrollbarTimers.get(scroller);
        if (previousTimer) window.clearTimeout(previousTimer);

        const timer = window.setTimeout(() => {
            scroller.classList.remove("scrollbar-active");
            appScrollbarTimers.delete(scroller);
        }, 1300);

        appScrollbarTimers.set(scroller, timer);
    }, true);
    const layersPanelToggle = document.getElementById("layers-panel-toggle");
    const measurementPanelToggle = document.getElementById("measurement-panel-toggle");
    const responsiveDeleteToggle = document.getElementById("responsive-delete-toggle");
    const svgPanelToggle = document.getElementById("svg-panel-toggle");
    const editorPanelClose = document.getElementById("editor-panel-close");
    const responsiveEditorPanel = document.getElementById("code-panel");
    const responsivePanelDragHandle = responsiveEditorPanel?.querySelector(".editor-panel-drawer-heading");

    // Drag either floating panel by its compact title bar. The panel remains
    // fixed to the viewport and never changes the canvas layout.
    if (responsivePanelDragHandle && responsiveEditorPanel) {
        let activePanelDrag = null;

        responsivePanelDragHandle.addEventListener("pointerdown", event => {
            if (event.target.closest("button")) return;
            const panel = editorLayout?.classList.contains("measurements-open")
                ? "measurements-open"
                : editorLayout?.classList.contains("layers-open")
                    ? "layers-open"
                    : null;
            if (!panel || event.button !== 0) return;

            const position = responsivePanelPositions[panel];
            if (!position) return;
            activePanelDrag = {
                pointerId: event.pointerId,
                panel,
                offsetX: event.clientX - position.left,
                offsetY: event.clientY - position.top
            };
            responsivePanelDragHandle.setPointerCapture(event.pointerId);
            responsivePanelDragHandle.classList.add("is-dragging");
            event.preventDefault();
        });

        responsivePanelDragHandle.addEventListener("pointermove", event => {
            if (!activePanelDrag || event.pointerId !== activePanelDrag.pointerId) return;
            const width = responsiveEditorPanel.getBoundingClientRect().width;
            const position = responsivePanelPositions[activePanelDrag.panel];
            position.left = Math.max(8, Math.min(event.clientX - activePanelDrag.offsetX, window.innerWidth - width - 8));
            position.top = Math.max(8, Math.min(event.clientY - activePanelDrag.offsetY, window.innerHeight - 70));
            responsiveEditorPanel.style.left = `${Math.round(position.left)}px`;
            responsiveEditorPanel.style.top = `${Math.round(position.top)}px`;
        });

        const finishPanelDrag = event => {
            if (!activePanelDrag || event.pointerId !== activePanelDrag.pointerId) return;
            const draggedPanel = activePanelDrag.panel;
            activePanelDrag = null;
            responsivePanelDragHandle.classList.remove("is-dragging");
            saveResponsivePanelPosition(draggedPanel);
        };
        responsivePanelDragHandle.addEventListener("pointerup", finishPanelDrag);
        responsivePanelDragHandle.addEventListener("pointercancel", finishPanelDrag);
    }

    function closeResponsiveEditorPanels() {
        editorLayout?.classList.remove("layers-open", "measurements-open", "panels-open", "svg-open");
        layersPanelToggle?.setAttribute("aria-expanded", "false");
        measurementPanelToggle?.setAttribute("aria-expanded", "false");
        svgPanelToggle?.setAttribute("aria-expanded", "false");
    }

    const responsivePanelPositionStorageKey = "iconMakerResponsiveEditorPanelPositions";

    function readResponsivePanelPositions() {
        try {
            const saved = JSON.parse(localStorage.getItem(responsivePanelPositionStorageKey));
            return saved && typeof saved === "object" ? saved : {};
        } catch (error) {
            console.warn("Could not read editor panel positions:", error);
            return {};
        }
    }

    const savedResponsivePanelPositions = readResponsivePanelPositions();
    const responsivePanelPositions = {
        "layers-open": null,
        "measurements-open": null
    };

    function saveResponsivePanelPosition(panel) {
        const position = responsivePanelPositions[panel];
        if (!position) return;

        const panelWidth = responsiveEditorPanel?.getBoundingClientRect().width || 280;
        const minLeft = 8;
        const maxLeft = Math.max(minLeft, window.innerWidth - panelWidth - 8);
        const minTop = 8;
        const maxTop = Math.max(minTop, window.innerHeight - 70);

        savedResponsivePanelPositions[panel] = {
            xRatio: maxLeft === minLeft ? 0 : (position.left - minLeft) / (maxLeft - minLeft),
            yRatio: maxTop === minTop ? 0 : (position.top - minTop) / (maxTop - minTop)
        };

        try {
            localStorage.setItem(
                responsivePanelPositionStorageKey,
                JSON.stringify(savedResponsivePanelPositions)
            );
        } catch (error) {
            console.warn("Could not save editor panel position:", error);
        }
    }

    function positionResponsiveEditorPanel(panel) {
        if (!responsiveEditorPanel) return;

        const width = Math.min(panel === "layers-open" ? 300 : 280, window.innerWidth - 16);
        let position = responsivePanelPositions[panel];

        // First opening starts near its own control. After that, keep the
        // user's chosen position for this panel.
        if (!position) {
            const saved = savedResponsivePanelPositions[panel];
            if (Number.isFinite(saved?.xRatio) && Number.isFinite(saved?.yRatio)) {
                const maxLeft = Math.max(8, window.innerWidth - width - 8);
                const maxTop = Math.max(8, window.innerHeight - 70);
                position = {
                    left: 8 + Math.max(0, Math.min(1, saved.xRatio)) * (maxLeft - 8),
                    top: 8 + Math.max(0, Math.min(1, saved.yRatio)) * (maxTop - 8)
                };
            } else {
                const toggle = panel === "layers-open" ? layersPanelToggle : measurementPanelToggle;
                const rect = toggle?.getBoundingClientRect();
                if (!rect) return;
                const left = rect.left + (rect.width / 2) - (width / 2);
                position = {
                    left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
                    top: rect.bottom + 6
                };
            }
            responsivePanelPositions[panel] = position;
        }

        position.left = Math.max(8, Math.min(position.left, window.innerWidth - width - 8));
        position.top = Math.max(8, Math.min(position.top, window.innerHeight - 70));
        responsiveEditorPanel.style.top = `${Math.round(position.top)}px`;
        responsiveEditorPanel.style.left = `${Math.round(position.left)}px`;
        responsiveEditorPanel.style.width = `${Math.round(width)}px`;
    }

    function openResponsiveEditorPanel(panel) {
        const willOpen = !editorLayout?.classList.contains(panel);
        closeResponsiveEditorPanels();
        if (!willOpen) return;

        editorLayout?.classList.add(panel);
        const isLayers = panel === "layers-open";
        const toggle = isLayers ? layersPanelToggle : measurementPanelToggle;
        toggle?.setAttribute("aria-expanded", "true");

        const heading = responsiveEditorPanel?.querySelector(".editor-panel-drawer-heading");
        if (heading) {
            const title = heading.querySelector("h3");
            const description = heading.querySelector("p");
            if (title) title.textContent = isLayers ? "Layers" : "Measurements";
            if (description) description.textContent = isLayers
                ? "Manage the shapes in your icon"
                : "View and edit the selected shape's measurements";
        }
        positionResponsiveEditorPanel(panel);
    }

    // The compact Delete control reuses the existing delete action unchanged.
    responsiveDeleteToggle?.addEventListener("click", () => deleteButton?.click());

    layersPanelToggle?.addEventListener("click", () => openResponsiveEditorPanel("layers-open"));
    measurementPanelToggle?.addEventListener("click", () => openResponsiveEditorPanel("measurements-open"));

    svgPanelToggle?.addEventListener("click", () => {
        const willOpen = !editorLayout?.classList.contains("svg-open");
        closeResponsiveEditorPanels();
        if (willOpen) {
            editorLayout?.classList.add("svg-open");
            svgPanelToggle.setAttribute("aria-expanded", "true");
        }
    });

    editorPanelClose?.addEventListener("click", closeResponsiveEditorPanels);
    window.addEventListener("resize", () => {
        if (editorLayout?.classList.contains("layers-open") || editorLayout?.classList.contains("measurements-open")) {
            if (editorLayout?.classList.contains("measurements-open")) {
                positionResponsiveEditorPanel("measurements-open");
            } else if (editorLayout?.classList.contains("layers-open")) {
                positionResponsiveEditorPanel("layers-open");
            }
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && (editorLayout?.classList.contains("layers-open") || editorLayout?.classList.contains("measurements-open") || editorLayout?.classList.contains("panels-open") || editorLayout?.classList.contains("svg-open"))) {
            closeResponsiveEditorPanels();
        }
    });

    showGuidelinesCheckbox?.addEventListener("change", () => {
        if (workspaceGuidelines) {
            workspaceGuidelines.style.display = showGuidelinesCheckbox.checked ? "inline" : "none";
        }
    });

    showCoordinatesCheckbox?.addEventListener("change", () => {
        if (coordinateLabels) {
            coordinateLabels.style.display = showCoordinatesCheckbox.checked ? "inline" : "none";
        }
        saveProjectToBrowser();
    });

    gridHighlightToggle?.addEventListener("change", () => {
        if (!gridHighlightToggle.checked && gridHoverMarker) {
            gridHoverMarker.style.display = "none";
        }
        saveProjectToBrowser();
    });

    pathStyleToggle?.addEventListener("change", saveProjectToBrowser);

    // ========================================================================
    // 25. APP INITIALIZATION LIFECYCLE
    // ========================================================================
    loadProjectManager();
    // Do not run the legacy Private-to-Official migration. Existing user projects stay private.
    restoreProjectFromBrowser();
    renderHomeProjects();
    renderUnfinishedProjects();
    updateSVGSource();

    // Restore view mode preference
    try {
        const savedView = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
        if (savedView === "list" || savedView === "grid") {
            homeViewMode = savedView;
            homeViewToggleBtns.forEach(b => b.classList.toggle("active", b.dataset.view === homeViewMode));
            homeProjectGrid?.classList.toggle("list-view", homeViewMode === "list");
        }
    } catch (e) { }

    resetProjectHistory();
    updateHistoryButtons();
    updateActiveProjectNameDisplay();


    // Supabase account bootstrap: preserve guest projects and isolate account-owned caches.
    let guestProjectManagerSnapshot = null;
    let activeCloudUserId = null;
    let cloudAuthSyncToken = 0;
    async function handleSupabaseAuthChanged(session) {
        const userId = session?.user?.id || null;
        if (userId && userId !== activeCloudUserId) {
            const syncToken = ++cloudAuthSyncToken;
            const isCurrentSync = () =>
                syncToken === cloudAuthSyncToken &&
                activeCloudUserId === userId &&
                window.IconMakerSupabase?.getSession?.()?.user?.id === userId;
            if (!guestProjectManagerSnapshot) {
                try { guestProjectManagerSnapshot = structuredClone(projectManager); }
                catch (_) { guestProjectManagerSnapshot = { activeProjectId: projectManager.activeProjectId, projects: [...projectManager.projects] }; }
            }
            activeCloudUserId = userId;
            try {
                const remoteProjects = await window.IconMakerSupabase.fetchPrivateProjects(userId);
                // Auth can change while the network request is pending. Never let
                // an older account's response replace the newly active account's
                // in-memory projects or be written into that account's cloud rows.
                if (!isCurrentSync()) return;
                const cacheRaw = localStorage.getItem(`iconMakerProjectsCloudCache:${userId}`);
                const cache = cacheRaw ? JSON.parse(cacheRaw) : null;
                const migrateGuest = localStorage.getItem("iconMakerLegacyCloudMigrationV1") !== "true";
                const guestProjects = migrateGuest ? (guestProjectManagerSnapshot?.projects || []) : [];
                // A cloud row is not automatically newer than the browser cache.
                // Autosaves can still be in flight when the account is reopened, so
                // choose the newest project payload by its own savedAt timestamp.
                const getProjectFreshness = project => {
                    // savedAt belongs to the project payload and tracks the
                    // actual editor save. A later database updated_at can merely
                    // mean an older snapshot was uploaded later, so use it only
                    // when the payload has no save timestamp.
                    const projectTimestamp = Date.parse(
                        project?.savedAt || project?.data?.savedAt || ""
                    );
                    if (Number.isFinite(projectTimestamp)) return projectTimestamp;
                    const cloudTimestamp = Date.parse(project?._cloudUpdatedAt || "");
                    return Number.isFinite(cloudTimestamp) ? cloudTimestamp : 0;
                };
                const combined = new Map();
                const candidates = [
                    ...guestProjects.map(project => ({ project, source: "guest" })),
                    ...(cache?.projects || []).map(project => ({ project, source: "cache" })),
                    ...remoteProjects.map(project => ({ project, source: "remote" }))
                ];
                candidates.forEach(({ project, source }) => {
                    if (!project || typeof project !== "object" || !project.id) return;
                    const id = String(project.id);
                    const previous = combined.get(id);
                    const nextTime = getProjectFreshness(project);
                    const previousTime = previous ? getProjectFreshness(previous.project) : -1;
                    if (!previous || nextTime > previousTime ||
                        (nextTime === previousTime && source === "remote")) {
                        combined.set(id, { project, source });
                    }
                });
                projectManager.projects = [...combined.values()].map(entry => entry.project);
                if (!projectManager.projects.length) projectManager.projects.push(createProject());
                const preferredId = cache?.activeProjectId || guestProjectManagerSnapshot?.activeProjectId;
                projectManager.activeProjectId = projectManager.projects.some(p => String(p.id) === String(preferredId))
                    ? preferredId : (projectManager.projects.find(p => p.status !== "finished") || projectManager.projects[0]).id;
                saveProjectManager();
                await window.IconMakerSupabase.savePrivateProjects(projectManager.projects, userId);
                if (!isCurrentSync()) return;
                if (migrateGuest && guestProjects.length) localStorage.setItem("iconMakerLegacyCloudMigrationV1", "true");
                const officialProjects = await window.IconMakerSupabase.fetchOfficialProjects();
                if (!isCurrentSync()) return;
                OFFICIAL_GALLERY_PROJECTS = officialProjects;
                renderHomeProjects(); renderManagementTable(); renderUnfinishedProjects(); updateProjectCounters();
                if (restorePrivateSpaceAfterAuth) {
                    restorePrivateSpaceAfterAuth = false;
                    setGallerySpace("private");
                }
                showToast("Private Library synced with your account.", "success");
            } catch (error) {
                if (!isCurrentSync()) return;
                console.error("Private Library sync failed:", error);
                showToast("Could not sync your Private Library. Existing browser projects were preserved.", "error");
            }
            return;
        }
        if (!userId && activeCloudUserId) {
            // Invalidate any account bootstrap still waiting on a network response.
            cloudAuthSyncToken++;
            activeCloudUserId = null;
            if (guestProjectManagerSnapshot) {
                projectManager = structuredClone(guestProjectManagerSnapshot);
                saveProjectManager();
                renderHomeProjects(); renderManagementTable(); renderUnfinishedProjects(); updateProjectCounters();
            }
            if (activeGallerySpace === "private") {
                activeGallerySpace = "official";
                try { localStorage.setItem(GALLERY_SPACE_STORAGE_KEY, "official"); } catch (_) {}
                updateGallerySpaceUI();
            }
        }
    }
    if (window.IconMakerSupabase?.available) {
        window.IconMakerSupabase.initialize({
            onAuthChanged: handleSupabaseAuthChanged,
            onOfficialProjectsChanged: projects => {
                OFFICIAL_GALLERY_PROJECTS = Array.isArray(projects) ? projects : [];
                renderHomeProjects();
                renderManagementTable();
                updateProjectCounters();
            },
            onOfficialMigrationComplete: result => {
                if (result?.error) {
                    showToast(result.error, "error");
                    return;
                }
                const message = result.published
                    ? `Published ${result.published} Official icon(s) to the shared library.`
                    : "All eligible Official icons are already in the shared library.";
                const details = result.alreadyPresent ? ` ${result.alreadyPresent} already existed.` : "";
                showToast(message + details, "success");
            }
        })
            .then(async () => {
                try {
                    OFFICIAL_GALLERY_PROJECTS = await window.IconMakerSupabase.fetchOfficialProjects();
                    renderHomeProjects(); renderManagementTable();
                } catch (error) {
                    console.error("Official Library load failed:", error);
                    showToast("Official Library could not load. Check your connection and refresh.", "error");
                }
            }).catch(error => console.error("Supabase initialization failed:", error));
    }

    console.log("✦ Icon Maker PRO successfully initialized.");
})();
