const byId = id => document.getElementById(id);

for (const action of ['login', 'feed', 'next']) {
    byId(action).addEventListener('click', () => window.player.act(action));
}
for (const option of ['auto', 'pin']) {
    byId(option).addEventListener('change', event => window.player.act(option, event.currentTarget.checked));
}
byId('site').addEventListener('change', event => window.player.act('site', event.currentTarget.value));
window.player.onState(({ host, feedback }) => {
    byId('host').textContent = host;
    byId('status').textContent = feedback;
});
