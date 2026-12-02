const test = require('node:test');
const assert = require('node:assert/strict');
const { sites, allowedPage } = require('../src/sites.cjs');

test('each provider permits its own feed and sign-in HTTPS pages', () => {
    for (const site of Object.values(sites)) {
        assert.equal(allowedPage(site, site.feed), true);
        assert.equal(allowedPage(site, site.login), true);
    }
});

test('lookalike hosts, custom ports, and cross-service redirects are blocked', () => {
    for (const url of ['https://www.instagram.com.example/reels/', 'http://www.instagram.com/reels/',
        'https://www.instagram.com:444/', 'https://login@www.instagram.com/', sites.tiktok.login,
        'file:///tmp/example.html', 'about:blank', '']) {
        assert.equal(allowedPage(sites.instagram, url), false);
    }
});
