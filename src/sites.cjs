const sites = Object.freeze({
    instagram: {
        title: 'Instagram',
        feed: 'https://www.instagram.com/reels/',
        login: 'https://www.instagram.com/accounts/login/?next=%2Freels%2F',
        hosts: ['instagram.com', 'www.instagram.com', 'm.instagram.com', 'accountscenter.instagram.com'],
    },
    tiktok: {
        title: 'TikTok',
        feed: 'https://www.tiktok.com/foryou',
        login: 'https://www.tiktok.com/login',
        hosts: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'accounts.tiktok.com'],
    },
});

function allowedPage(site, address) {
    const url = URL.parse(address);
    return Boolean(url && url.protocol === 'https:' && !url.username && !url.password && !url.port
        && site.hosts.includes(url.hostname));
}

module.exports = { sites, allowedPage };
