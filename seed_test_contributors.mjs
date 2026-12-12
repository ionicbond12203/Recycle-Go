import 'dotenv/config';

/**
 * Algorithm Test Data Seeder
 * 
 * This script inserts test contributor locations into Supabase
 * for testing the Standard vs Green routing algorithms.
 * 
 * Usage:
 *   node seed_test_contributors.mjs scenario_a     (5 points - Ayer Keroh flat)
 *   node seed_test_contributors.mjs scenario_b     (15 points - Ayer Keroh flat)
 *   node seed_test_contributors.mjs scenario_c     (5 points - Bukit Antarabangsa hills)
 *   node seed_test_contributors.mjs scenario_d     (15 points - Bukit Antarabangsa hills)
 *   node seed_test_contributors.mjs cleanup        (remove only test data)
 *
 * On a project with pickup RLS enabled, append --sql to print a transaction
 * for review in the project's SQL editor. This makes no network requests.
 * Never put a service-role key in an Expo environment variable.
 * 
 * All test contributors use UUIDs prefixed with "00000000-0000-4000-8000-" so cleanup
 * removes only test rows (plus legacy "test_algo_" rows from older versions).
 */

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

const sqlOnly = process.argv.includes('--sql');
if (!sqlOnly && (!SUPABASE_URL || !SUPABASE_KEY)) {
    throw new Error('Missing Supabase config. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.');
}

// IDs must be valid UUIDs: the collector search looks them up in profiles.id (uuid).
// All test IDs share this prefix so cleanup can target them without touching real data.
const TEST_PREFIX = '00000000-0000-4000-8000-';
const LEGACY_TEST_PREFIX = 'test_algo_';
const testId = (suffix) => `${TEST_PREFIX}${suffix.padStart(12, '0')}`;

// ============================================================
// Ayer Keroh, Malacca Test Points
// Center: 2.2634°N, 102.2925°E
// Points spread across different elevations and road networks
// ============================================================

// Scenario A: 5 points within ~5km radius (Low Density)
const SCENARIO_A = [
    { id: testId('a1'), latitude: 2.2680, longitude: 102.2880, name: 'Test Point A1 - Taman Merdeka' },
    { id: testId('a2'), latitude: 2.2590, longitude: 102.2970, name: 'Test Point A2 - Ayer Keroh Heights' },
    { id: testId('a3'), latitude: 2.2720, longitude: 102.2950, name: 'Test Point A3 - Taman Tasik' },
    { id: testId('a4'), latitude: 2.2550, longitude: 102.2850, name: 'Test Point A4 - Zoo Melaka Area' },
    { id: testId('a5'), latitude: 2.2650, longitude: 102.3010, name: 'Test Point A5 - MITC Area' },
];

// Scenario B: 15 points within ~10km radius (High Density)
const SCENARIO_B = [
    // Include all 5 from Scenario A
    ...SCENARIO_A,
    // 10 additional points spread further out
    { id: testId('b6'),  latitude: 2.2480, longitude: 102.2780, name: 'Test Point B6 - Durian Tunggal' },
    { id: testId('b7'),  latitude: 2.2800, longitude: 102.2900, name: 'Test Point B7 - Lebuh AMJ' },
    { id: testId('b8'),  latitude: 2.2530, longitude: 102.3050, name: 'Test Point B8 - Taman Muzium' },
    { id: testId('b9'),  latitude: 2.2750, longitude: 102.2800, name: 'Test Point B9 - Taman Ayer Keroh' },
    { id: testId('b10'), latitude: 2.2400, longitude: 102.2900, name: 'Test Point B10 - Peringgit' },
    { id: testId('b11'), latitude: 2.2850, longitude: 102.3000, name: 'Test Point B11 - Bukit Katil' },
    { id: testId('b12'), latitude: 2.2600, longitude: 102.2700, name: 'Test Point B12 - Taman Sri Duyong' },
    { id: testId('b13'), latitude: 2.2700, longitude: 102.3100, name: 'Test Point B13 - Taman Seri Rambai' },
    { id: testId('b14'), latitude: 2.2450, longitude: 102.3000, name: 'Test Point B14 - Batu Berendam' },
    { id: testId('b15'), latitude: 2.2900, longitude: 102.2850, name: 'Test Point B15 - Krubong' },
];

// Scenario C: 5 points spread across different hills/valleys (Multi-Hill Region)
// Center: 3.186191°N, 101.770358°E (Giant Bukit Antarabangsa)
const SCENARIO_C = [
    { id: testId('c1'), latitude: 3.1810, longitude: 101.7650, name: 'Test Point C1 - Bukit Antarabangsa Hill' },
    { id: testId('c2'), latitude: 3.1610, longitude: 101.7560, name: 'Test Point C2 - Ukay Heights Hill' },
    { id: testId('c3'), latitude: 3.1950, longitude: 101.7450, name: 'Test Point C3 - Wangsa Maju Valley (Flat)' },
    { id: testId('c4'), latitude: 3.2100, longitude: 101.7550, name: 'Test Point C4 - Melawati Hill' },
    { id: testId('c5'), latitude: 3.2050, longitude: 101.7580, name: 'Test Point C5 - Zooview Slope' },
];

// Scenario D: 15 points spread across different hills/valleys (High Density Hill Region)
const SCENARIO_D = [
    ...SCENARIO_C,
    { id: testId('d6'),  latitude: 3.1750, longitude: 101.7720, name: 'Test Point D6 - Ampang Heights Hill' },
    { id: testId('d7'),  latitude: 3.1650, longitude: 101.7800, name: 'Test Point D7 - Lembah Jaya Valley' },
    { id: testId('d8'),  latitude: 3.1850, longitude: 101.7900, name: 'Test Point D8 - Hulu Langat Pass' },
    { id: testId('d9'),  latitude: 3.1900, longitude: 101.7580, name: 'Test Point D9 - Beverly Heights Slope' },
    { id: testId('d10'), latitude: 3.1700, longitude: 101.7480, name: 'Test Point D10 - Ampang Jaya Flat' },
    { id: testId('d11'), latitude: 3.2000, longitude: 101.7700, name: 'Test Point D11 - Kemensah Heights Hill' },
    { id: testId('d12'), latitude: 3.1550, longitude: 101.7650, name: 'Test Point D12 - Ampang Point Area' },
    { id: testId('d13'), latitude: 3.2150, longitude: 101.7620, name: 'Test Point D13 - Melawati Valley' },
    { id: testId('d14'), latitude: 3.1800, longitude: 101.7500, name: 'Test Point D14 - Dataran Ukay' },
    { id: testId('d15'), latitude: 3.2020, longitude: 101.7820, name: 'Test Point D15 - Hulu Kelang Hill' },
];

// ============================================================
// Supabase REST API Helper
// ============================================================
async function supabaseRequest(method, table, data = null, query = '') {
    const url = `${SUPABASE_URL}/rest/v1/${table}${query}`;
    const options = {
        method,
        headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            'Prefer': method === 'POST' ? 'resolution=merge-duplicates' : 'return=minimal',
        },
    };
    if (data) options.body = JSON.stringify(data);
    
    const res = await fetch(url, options);
    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Supabase ${method} ${table} failed: ${res.status} - ${errText}`);
    }
    if (method === 'GET') return res.json();
    return null;
}

// ============================================================
// Seed Contributors
// ============================================================
function buildTestRows(points) {
    const contributors = points.map(p => ({
        id: p.id,
        latitude: p.latitude,
        longitude: p.longitude,
        status: 'active',           // Must be 'active' so Collector can find them
        collector_id: null,
    }));

    // Also insert dummy scanned_items so waste types show up
    const materials = ['Plastic', 'Paper', 'Metal', 'Glass', 'E-Waste'];
    const scannedItems = [];
    
    for (const p of points) {
        // Each contributor gets 1-2 random materials
        const numItems = 1 + Math.floor(Math.random() * 2);
        for (let i = 0; i < numItems; i++) {
            scannedItems.push({
                contributor_id: p.id,
                name: `Test ${materials[i % materials.length]} Item`,
                material: materials[i % materials.length],
                points: 5 + Math.floor(Math.random() * 15),
                image_uri: 'https://placehold.co/200x200/2D5A27/white?text=Test',
                co2_saved: 0.3 + Math.random() * 2,
                transaction_id: null,  // Must be null to show as "pending"
            });
        }
    }

    return { contributors, scannedItems };
}

async function seedContributors(points) {
    const { contributors, scannedItems } = buildTestRows(points);
    await supabaseRequest('POST', 'contributors', contributors, '?on_conflict=id');
    console.log(`[OK] Inserted ${contributors.length} contributors into 'contributors' table`);
    await supabaseRequest('POST', 'scanned_items', scannedItems);
    console.log(`[OK] Inserted ${scannedItems.length} scanned_items for waste type display`);

    console.log('\n--- Test Points Summary ---');
    for (const p of points) {
        console.log(`  ${p.id.padEnd(36)} | ${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)} | ${p.name}`);
    }
    console.log('');
}

// ============================================================
// Cleanup
// ============================================================
async function cleanup() {
    console.log('\nThis will delete ONLY seeded test contributors and their scanned_items');
    console.log(`(IDs starting with "${TEST_PREFIX}" or the legacy "${LEGACY_TEST_PREFIX}"). Real data is kept.\n`);

    // Wait for user to confirm via stdin
    const confirmed = await new Promise((resolve) => {
        process.stdout.write('Type "yes" to confirm, anything else to abort: ');
        process.stdin.setEncoding('utf8');
        process.stdin.once('data', (input) => {
            process.stdin.pause();
            resolve(input.trim().toLowerCase() === 'yes');
        });
    });

    if (!confirmed) {
        console.log('\nAborted. No data was deleted.\n');
        return;
    }

    console.log('\nCleaning up test data...\n');

    const testFilter = (column) =>
        `?or=(${column}.like.${TEST_PREFIX}*,${column}.like.${LEGACY_TEST_PREFIX}*)`;

    await supabaseRequest('DELETE', 'scanned_items', null, testFilter('contributor_id'));
    console.log('[OK] Deleted test scanned_items');

    await supabaseRequest('DELETE', 'contributors', null, testFilter('id'));
    console.log('[OK] Deleted test contributors');

    console.log('\n✅ Cleanup complete! Only test data was removed.\n');
}

// ============================================================
// Main
// ============================================================
const command = process.argv[2] || 'scenario_a';

function printTestSql(command) {
    const scenarios = new Map([
        ['scenario_a', SCENARIO_A], ['scenario_b', SCENARIO_B],
        ['scenario_c', SCENARIO_C], ['scenario_d', SCENARIO_D],
    ]);
    if (command === 'cleanup') {
        console.log(`-- Review before running. Only remove unassigned test points and unlinked items.
begin;
with removed as (
    delete from public.contributors
    where (starts_with(id, '${TEST_PREFIX}') or starts_with(id, '${LEGACY_TEST_PREFIX}'))
      and status = 'active' and collector_id is null
    returning id
)
delete from public.scanned_items where contributor_id in (select id from removed)
    and transaction_id is null;
commit;`);
        return;
    }
    if (!scenarios.has(command)) throw new Error('Unknown test scenario');
    const { contributors, scannedItems } = buildTestRows(scenarios.get(command));
    const json = rows => "'" + JSON.stringify(rows).replaceAll("'", "''") + "'::jsonb";
    console.log(`-- Only seed missing points. Never replace an assignment or duplicate its items.
begin;
with added as (
    insert into public.contributors (id, latitude, longitude, status, collector_id)
    select id, latitude, longitude, status, collector_id
    from jsonb_populate_recordset(null::public.contributors, ${json(contributors)})
    on conflict (id) do nothing returning id
)
insert into public.scanned_items (contributor_id, name, material, points, image_uri, co2_saved)
select contributor_id, name, material, points, image_uri, co2_saved
from jsonb_populate_recordset(null::public.scanned_items, ${json(scannedItems)})
where contributor_id in (select id from added);
commit;`);
}

if (sqlOnly) {
    printTestSql(command);
} else {
    console.log('=============================================');
    console.log('  Algorithm Test Data Seeder');
    console.log(`  Command: ${command}`);
    console.log('=============================================');

    switch (command) {
        case 'scenario_a':
            await seedContributors(SCENARIO_A);
            console.log('Now open your Collector app and press "Search".');
            console.log('You should see 5 contributors near Ayer Keroh.');
            console.log('Add all 5 to queue, then press "Start Route".');
            console.log('Switch between Standard/Green mode and note the console logs.');
            console.log('\n[ALGO-BENCHMARK] logs will appear in Metro/Logcat.\n');
            break;

        case 'scenario_b':
            await seedContributors(SCENARIO_B);
            console.log('Now open your Collector app and press "Search".');
            console.log('You should see 15 contributors near Ayer Keroh.');
            console.log('Add all 15 to queue, then press "Start Route".');
            console.log('Switch between Standard/Green mode and note the console logs.');
            console.log('\n[ALGO-BENCHMARK] logs will appear in Metro/Logcat.\n');
            break;

        case 'scenario_c':
            await seedContributors(SCENARIO_C);
            console.log('Now open your Collector app (GPS spoofed near Bukit Antarabangsa) and press "Search".');
            console.log('You should see 5 contributors on the hill.');
            console.log('Add all 5 to queue, then press "Start Route".');
            console.log('Switch between Standard/Green mode to see real terrain path optimization.');
            console.log('\n[ALGO-BENCHMARK] logs will appear in Metro/Logcat.\n');
            break;

        case 'scenario_d':
            await seedContributors(SCENARIO_D);
            console.log('Now open your Collector app (GPS spoofed near Bukit Antarabangsa) and press "Search".');
            console.log('You should see 15 contributors spread across Bukit Antarabangsa hills.');
            console.log('Add all 15 to queue, then press "Start Route".');
            console.log('Switch between Standard/Green mode to see high density terrain path optimization.');
            console.log('\n[ALGO-BENCHMARK] logs will appear in Metro/Logcat.\n');
            break;

        case 'cleanup':
            await cleanup();
            break;

        default:
            console.log('Usage:');
            console.log('  node seed_test_contributors.mjs scenario_a   (5 points - Ayer Keroh flat)');
            console.log('  node seed_test_contributors.mjs scenario_b   (15 points - Ayer Keroh flat)');
            console.log('  node seed_test_contributors.mjs scenario_c   (5 points - Bukit Antarabangsa hills)');
            console.log('  node seed_test_contributors.mjs scenario_d   (15 points - Bukit Antarabangsa hills)');
            console.log('  node seed_test_contributors.mjs cleanup      (remove test rows only)');
    }
}
