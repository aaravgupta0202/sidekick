#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const Ajv2020 = require('ajv/dist/2020');
const ajv = new Ajv2020({ allErrors: true });

const args = process.argv.slice(2);
const command = args[0];

const BUNDLE_FORMAT = 'sidekick-companion-bundle@1';

// Text files that make up a Companion package (docs/PACKAGE_FORMAT.md).
// Stored inline as strings in a bundle. Anything under assets/ is stored
// base64-encoded separately since it may be binary.
const PACKAGE_FILES = [
    'manifest.json',
    'capabilities.json',
    'permissions.json',
    'triggers.json',
    'layout.json',
    'settings.schema.json',
    'logic.ts',
    'CHANGELOG.md'
];

const SCHEMA_FILES = [
    'manifest.json',
    'capabilities.json',
    'permissions.json',
    'triggers.json',
    'layout.json',
    'settings.schema.json'
];

function validateCompanion(companionPath) {
    const schemaDir = path.join(__dirname, '../schema');
    let allValid = true;
    const results = [];

    for (const file of SCHEMA_FILES) {
        const filePath = path.join(companionPath, file);
        const schemaPath = path.join(schemaDir, file.replace('.json', '.schema.json'));

        if (!fs.existsSync(filePath)) {
            results.push({ file, status: 'SKIP', reason: 'Not found' });
            continue;
        }
        if (!fs.existsSync(schemaPath)) {
            results.push({ file, status: 'WARN', reason: 'No schema found to validate against' });
            continue;
        }
        try {
            const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
            const validate = ajv.compile(schema);
            const valid = validate(data);
            if (valid) {
                results.push({ file, status: 'PASS' });
            } else {
                results.push({ file, status: 'FAIL', errors: validate.errors });
                allValid = false;
            }
        } catch (e) {
            results.push({ file, status: 'ERROR', reason: e.message });
            allValid = false;
        }
    }

    return { allValid, results };
}

function printValidationResults(results) {
    for (const r of results) {
        if (r.status === 'PASS') console.log(`[PASS] ${r.file}`);
        else if (r.status === 'SKIP') console.log(`[SKIP] ${r.file} (${r.reason})`);
        else if (r.status === 'WARN') console.log(`[WARN] ${r.file} (${r.reason})`);
        else {
            console.error(`[${r.status}] ${r.file}`);
            if (r.errors) console.error(r.errors);
            if (r.reason) console.error(r.reason);
        }
    }
}

function collectAssetFiles(companionPath) {
    const assetsDir = path.join(companionPath, 'assets');
    if (!fs.existsSync(assetsDir)) return [];
    return fs
        .readdirSync(assetsDir, { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => path.join('assets', e.name));
}

if (command === 'validate') {
    const targetDir = args[1] || '.';
    const companionPath = path.resolve(process.cwd(), targetDir);

    console.log(`\nValidating Companion package at: ${companionPath}\n`);
    const { allValid, results } = validateCompanion(companionPath);
    printValidationResults(results);

    if (allValid) {
        console.log(`\n✅ Companion package is valid!`);
        process.exit(0);
    } else {
        console.log(`\n❌ Companion package failed validation.`);
        process.exit(1);
    }
} else if (command === 'pack') {
    // Export: validate + bundle a Companion folder into one distributable
    // file. This is the artifact a creator uploads to the Marketplace
    // (docs/ARCHITECTURE.md §3.3) once it exists — no real archive format
    // or the Marketplace's own packaging exists yet, so this plain-JSON
    // bundle is the MVP stand-in. See docs/PACKAGE_FORMAT.md.
    const targetDir = args[1] || '.';
    const companionPath = path.resolve(process.cwd(), targetDir);

    console.log(`\nValidating Companion package at: ${companionPath}\n`);
    const { allValid, results } = validateCompanion(companionPath);
    printValidationResults(results);

    if (!allValid) {
        console.log(`\n❌ Refusing to pack an invalid Companion package.`);
        process.exit(1);
    }

    const manifestPath = path.join(companionPath, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
        console.error('\n❌ manifest.json not found — cannot determine Companion id/version.');
        process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    const defaultOutFile = `${manifest.id || 'companion'}-${manifest.version || '0.0.0'}.sidekick-companion.json`;
    const outPath = path.resolve(process.cwd(), args[2] || defaultOutFile);

    const files = {};
    for (const rel of PACKAGE_FILES) {
        const filePath = path.join(companionPath, rel);
        if (fs.existsSync(filePath)) {
            files[rel] = fs.readFileSync(filePath, 'utf8');
        }
    }
    for (const rel of collectAssetFiles(companionPath)) {
        const filePath = path.join(companionPath, rel);
        files[rel] = `base64:${fs.readFileSync(filePath).toString('base64')}`;
    }

    const bundle = { format: BUNDLE_FORMAT, packedAt: new Date().toISOString(), files };
    fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2));
    console.log(`\n✅ Packed to ${outPath}`);
} else if (command === 'unpack') {
    // Import: the other half of `pack` — reverses a bundle back into a
    // Companion package folder a user (or the desktop runtime's Companion
    // loader) can read. See docs/PACKAGE_FORMAT.md.
    const bundlePath = args[1];
    if (!bundlePath) {
        console.error('Usage: sidekick-cli unpack <bundle.sidekick-companion.json> [outDir]');
        process.exit(1);
    }

    const resolvedBundlePath = path.resolve(process.cwd(), bundlePath);
    const bundle = JSON.parse(fs.readFileSync(resolvedBundlePath, 'utf8'));
    if (bundle.format !== BUNDLE_FORMAT) {
        console.error(`❌ Unrecognized bundle format: ${bundle.format}`);
        process.exit(1);
    }

    const manifest = JSON.parse(bundle.files['manifest.json'] || '{}');
    const outPath = path.resolve(process.cwd(), args[2] || manifest.id || 'companion');

    for (const [rel, content] of Object.entries(bundle.files)) {
        const filePath = path.join(outPath, rel);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        if (typeof content === 'string' && content.startsWith('base64:')) {
            fs.writeFileSync(filePath, Buffer.from(content.slice('base64:'.length), 'base64'));
        } else {
            fs.writeFileSync(filePath, content);
        }
    }

    console.log(`\n✅ Unpacked to ${outPath}`);

    console.log(`\nValidating unpacked Companion package at: ${outPath}\n`);
    const { allValid, results } = validateCompanion(outPath);
    printValidationResults(results);
    console.log(allValid ? '\n✅ Unpacked package is valid!' : '\n❌ Unpacked package failed validation.');
} else {
    console.log('sidekick-cli commands:');
    console.log('  validate <path>            Check a Companion package against JSON schemas');
    console.log('  pack <path> [outFile]      Validate and bundle a Companion package for distribution');
    console.log('  unpack <bundle> [outDir]   Unpack a bundle back into a Companion package folder');
}
