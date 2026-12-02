(() => {
    'use strict';

    const nextSelectors = {
        instagram: '[aria-label="Next reel" i], [aria-label="Next video" i], [aria-label="Scroll down" i]',
        tiktok: '[data-e2e="feed-navigation-next"], [data-e2e="arrow-down"], [data-e2e="arrow-right"], [aria-label="Go to next video" i], [aria-label="Next video" i], [aria-label="Scroll down" i]',
    };
    const editor = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
    let enabled = false;
    let visible = true;
    let suspended;
    let timer;
    let previous;
    let pending;
    let lastInputAt = -Infinity;

    function feed() {
        if (location.protocol !== 'https:') return;
        const { hostname, pathname } = location;
        if (['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(hostname)
            && /^\/reels?(\/|$)/.test(pathname)) return 'instagram';
        if (['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'].includes(hostname)
            && /^(\/$|\/(foryou|following)(\/|$)|\/@[^/]+\/video\/\d+\/?$)/.test(pathname)) return 'tiktok';
    }

    function visibleArea(element) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (style.visibility !== 'visible' || style.opacity === '0') return 0;
        return Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0))
            * Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
    }

    function currentVideo() {
        let best;
        let largestArea = 0;
        for (const video of document.querySelectorAll('video')) {
            const rect = video.getBoundingClientRect();
            if (rect.width < 80 || rect.height < 100) continue;
            const area = visibleArea(video);
            if (area < Math.min(rect.width * rect.height, innerWidth * innerHeight) * 0.25) continue;
            if (area > largestArea) {
                best = video;
                largestArea = area;
            }
        }
        return best;
    }

    function scrollForward(video) {
        const root = document.scrollingElement;
        let container = video.parentElement;
        while (container && container !== root) {
            if (/^(auto|scroll)$/.test(getComputedStyle(container).overflowY)
                && container.scrollHeight > container.clientHeight + 16) break;
            container = container.parentElement;
        }
        container ||= root;
        if (!container || container.scrollHeight - container.clientHeight - container.scrollTop < 8) return false;

        const rect = video.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const adjacent = [...container.querySelectorAll('video')]
            .map(candidate => candidate.getBoundingClientRect())
            .filter(candidate => candidate.width >= 80 && candidate.height >= 100
                && candidate.top > rect.top + rect.height * 0.5
                && candidate.left <= center && candidate.right >= center)
            .sort((first, second) => first.top - second.top)[0];
        const distance = adjacent ? adjacent.top - rect.top : container.clientHeight;
        container.scrollBy({ top: distance, behavior: 'smooth' });
        return true;
    }

    function advance(site, video) {
        if (pending) return 'moving';
        const source = video.currentSrc;
        const control = [...document.querySelectorAll(nextSelectors[site])]
            .map(element => element.closest('button, [role="button"]'))
            .find(button => button && !button.disabled && button.getAttribute('aria-disabled') !== 'true'
                && visibleArea(button) > 0);
        if (control) control.click();
        else if (!scrollForward(video)) return 'unavailable';

        pending = { video, source, until: performance.now() + 3500 };
        previous = undefined;
        updateTimer();
        return 'moving';
    }

    function tick() {
        const site = feed();
        if (!site) {
            previous = undefined;
            pending = undefined;
            updateTimer();
            return;
        }
        if (!visible || document.visibilityState === 'hidden' || document.activeElement?.closest(editor)) {
            previous = undefined;
            return;
        }

        const video = currentVideo();
        const now = performance.now();
        if (pending) {
            if (video?.currentSrc && (video !== pending.video || video.currentSrc !== pending.source)) {
                pending = undefined;
                if (video.paused) video.play().catch(() => {});
            } else if (now >= pending.until) {
                pending = undefined;
            }
            updateTimer();
            return;
        }

        if (!video || video.paused || !Number.isFinite(video.duration) || video.duration <= 0) {
            previous = undefined;
            return;
        }

        const duration = video.duration;
        const current = video.currentTime;
        // Sites can restart a clip before issuing an ended event. Watch for the wrap.
        const edge = Math.min(duration * 0.4, Math.max(0.6, video.playbackRate * 0.65));
        const wrapped = previous?.video === video && previous.source === video.currentSrc
            && previous.time >= duration - edge && current <= edge && current < previous.time
            && now - lastInputAt > 1000;
        if (wrapped) advance(site, video);
        else previous = { video, source: video.currentSrc, time: current };
    }

    function updateTimer() {
        if ((enabled || pending) && timer === undefined) timer = setInterval(tick, 180);
        if (!enabled && !pending && timer !== undefined) {
            clearInterval(timer);
            timer = undefined;
        }
    }

    if (!feed()) return;

    document.addEventListener('ended', event => {
        const site = feed();
        if (enabled && visible && site && document.visibilityState !== 'hidden'
            && !document.activeElement?.closest(editor) && event.target === currentVideo()) {
            advance(site, event.target);
        }
    }, true);

    function pause(video) {
        if (video && !video.paused) {
            suspended = { video, source: video.currentSrc };
            video.pause();
        }
    }

    document.addEventListener('play', event => {
        if (!visible && feed() && event.target.tagName === 'VIDEO') pause(event.target);
    }, true);

    for (const type of ['pointerdown', 'keydown']) {
        document.addEventListener(type, event => {
            if (feed() && event.isTrusted) lastInputAt = performance.now();
        }, true);
    }

    globalThis.reelPlayer = {
        setVisible(value) {
            if (visible === value) return;
            visible = value;
            if (!visible && feed()) pause(currentVideo());
            else if (visible && suspended) {
                const { video, source } = suspended;
                suspended = undefined;
                if (feed() && video.isConnected && video.currentSrc === source) video.play().catch(() => {});
            }
        },
        setEnabled(value) {
            enabled = value;
            if (!enabled) {
                previous = undefined;
                pending = undefined;
            }
            updateTimer();
        },
        next() {
            const site = feed();
            if (!site || !visible) return 'outside-feed';
            const video = currentVideo();
            return video ? advance(site, video) : 'no-video';
        },
    };
})();
