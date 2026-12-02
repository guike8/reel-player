const { execFileSync } = require('node:child_process');
const { basename, dirname, join, resolve } = require('node:path');
const { packager } = require('@electron/packager');
const { version, devDependencies } = require('../package.json');

async function build() {
    const platform = process.platform;
    const arch = process.argv[2] ?? process.arch;
    const supported = {
        darwin: ['arm64', 'x64', 'universal'], win32: ['arm64', 'x64'], linux: ['arm64', 'x64'],
    };
    if (!supported[platform]?.includes(arch)) throw new Error(`Unsupported build target ${platform}-${arch}`);

    const output = resolve(__dirname, '../dist');
    const [bundle] = await packager({
        dir: resolve(__dirname, '..'),
        out: output,
        name: 'Reel Player',
        executableName: 'ReelPlayer',
        appBundleId: 'local.reelplayer.ReelPlayer',
        electronVersion: devDependencies.electron,
        platform,
        arch,
        asar: true,
        prune: false,
        overwrite: true,
        ignore: /^\/(?:node_modules|dist|\.git|\.github|test|scripts)(?:\/|$)/,
    });

    const system = { darwin: 'macos', win32: 'windows', linux: 'linux' }[platform];
    const base = join(output, `ReelPlayer-${version}-${system}-${arch}`);
    const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
    if (platform === 'darwin') {
        const app = join(bundle, 'Reel Player.app');
        const executable = join(app, 'Contents', 'MacOS', 'ReelPlayer');
        const slices = arch === 'universal' ? ['arm64', 'x86_64'] : [arch === 'x64' ? 'x86_64' : arch];
        run('lipo', [executable, '-verify_arch', ...slices]);
        run('codesign', ['--force', '--deep', '--sign', '-', app]);
        run('codesign', ['--verify', '--deep', '--strict', app]);
        run('ditto', ['-c', '-k', '--keepParent', '--norsrc', app, `${base}.zip`]);
    } else if (platform === 'win32') {
        run('tar.exe', ['-a', '-cf', `${base}.zip`, '-C', dirname(bundle), basename(bundle)]);
    } else {
        run('tar', ['-czf', `${base}.tar.gz`, '-C', dirname(bundle), basename(bundle)]);
    }
}

build().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
