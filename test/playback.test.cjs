const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const script = readFileSync(join(__dirname, '../src/playback.js'), 'utf8');

function fixture(url = 'https://www.instagram.com/reels/', controlMatches = () => true) {
    let time = 0;
    let tick;
    let clicks = 0;
    let scroll = 0;
    const events = {};
    const visible = { left: 50, right: 350, top: 0, bottom: 490, width: 300, height: 490 };
    const video = {
        currentTime: 0, duration: 10, playbackRate: 1, currentSrc: 'clip-one', paused: false,
        isConnected: true, tagName: 'VIDEO',
        getBoundingClientRect: () => visible,
        pause: () => { video.paused = true; },
        play: async () => { video.paused = false; },
    };
    const control = {
        getBoundingClientRect: () => visible,
        closest: () => control,
        getAttribute: () => null,
        click: () => { clicks++; },
    };
    const controls = [control];
    const videos = [video];
    const scroller = {
        scrollHeight: 2000, clientHeight: 510, scrollTop: 0,
        querySelectorAll: () => videos,
        scrollBy: ({ top }) => { scroll += top; },
    };
    video.parentElement = scroller;
    const document = {
        visibilityState: 'visible',
        activeElement: { closest: () => null },
        querySelectorAll: selector => selector === 'video' ? videos : controlMatches(selector) ? controls : [],
        addEventListener: (name, callback) => { events[name] = callback; },
        scrollingElement: scroller,
    };
    const context = {
        document,
        location: new URL(url),
        performance: { now: () => time },
        innerHeight: 510,
        innerWidth: 420,
        getComputedStyle: () => ({ visibility: 'visible', opacity: '1', overflowY: 'auto' }),
        setInterval: callback => { tick = callback; return 1; },
        clearInterval: () => { tick = undefined; },
    };
    runInNewContext(script, context);
    return {
        player: context.reelPlayer, video, document, scroller, controls, videos,
        clicks: () => clicks,
        scroll: () => scroll,
        advanceTime: (elapsed = 180) => { time += elapsed; tick?.(); },
        event: (name, details = {}) => events[name](details),
    };
}

test('automatic playback advances once on end and starts the new visible clip', () => {
    const f = fixture();
    f.event('ended', { target: f.video });
    assert.equal(f.clicks(), 0);
    f.player.setEnabled(true);
    f.event('ended', { target: f.video });
    f.event('ended', { target: f.video });
    assert.equal(f.clicks(), 1);
    f.video.currentSrc = 'clip-two';
    f.video.paused = true;
    f.advanceTime();
    assert.equal(f.video.paused, false);
    f.event('ended', { target: f.video });
    assert.equal(f.clicks(), 2);
});

test('looping clips advance after the wrap', () => {
    const f = fixture('https://www.tiktok.com/foryou');
    f.player.setEnabled(true);
    f.video.currentTime = 9.8;
    f.advanceTime();
    f.video.currentTime = 0.1;
    f.advanceTime();
    assert.equal(f.clicks(), 1);
});

test('TikTok advances through the For You feed’s next-video button', () => {
    const f = fixture('https://www.tiktok.com/foryou', selector => selector.includes('[data-e2e="feed-navigation-next"]'));
    assert.equal(f.player.next(), 'moving');
    assert.equal(f.clicks(), 1);
    assert.equal(f.scroll(), 0);
});

test('manual seeking and typing do not advance the feed', () => {
    const f = fixture();
    f.player.setEnabled(true);
    f.video.currentTime = 9.8;
    f.advanceTime();
    f.event('pointerdown', { isTrusted: true });
    f.video.currentTime = 0.1;
    f.advanceTime();
    f.document.activeElement.closest = () => ({});
    f.event('ended', { target: f.video });
    assert.equal(f.clicks(), 0);
});

test('manual skip scrolls to the next clip without a next control', () => {
    const f = fixture();
    f.controls.pop();
    f.videos.push({ getBoundingClientRect: () => ({ left: 50, right: 350, top: 525, bottom: 1015, width: 300, height: 490 }) });
    assert.equal(f.player.next(), 'moving');
    assert.equal(f.scroll(), 525);
    f.advanceTime(3501);
    f.scroller.scrollTop = 1490;
    assert.equal(f.player.next(), 'unavailable');
});

test('sign-in pages and off-site URLs are outside the playback controls', () => {
    for (const url of ['https://www.instagram.com/accounts/login/', 'https://www.tiktok.com/login',
        'https://www.instagram.com.example/reels/', 'http://www.tiktok.com/foryou']) {
        const f = fixture(url);
        assert.equal(f.player, undefined);
        assert.equal(f.clicks(), 0);
    }
});

test('an inactive panel or hidden page stops automatic playback', () => {
    const f = fixture();
    f.player.setEnabled(true);
    f.document.visibilityState = 'hidden';
    f.event('ended', { target: f.video });
    f.document.visibilityState = 'visible';
    f.player.setEnabled(false);
    f.event('ended', { target: f.video });
    assert.equal(f.clicks(), 0);
});

test('hiding pauses a clip and showing resumes it when the source is unchanged', () => {
    const f = fixture();
    f.player.setVisible(false);
    assert.equal(f.video.paused, true);
    assert.equal(f.player.next(), 'outside-feed');
    f.player.setVisible(true);
    assert.equal(f.video.paused, false);
    f.player.setVisible(false);
    f.video.currentSrc = 'new-clip';
    f.player.setVisible(true);
    assert.equal(f.video.paused, true);
});
