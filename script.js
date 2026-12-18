let rawDataset = [];
let benchmarkResults = [];
let runtimeChart = null;

// Elemen DOM
const csvFileInput = document.getElementById('csvFileInput');
const datasetStatus = document.getElementById('datasetStatus');
const methodSelect = document.getElementById('methodSelect');
const sortColumn = document.getElementById('sortColumn');
const scenarioSelect = document.getElementById('scenarioSelect');
const inputSize = document.getElementById('inputSize');
const runSingleBtn = document.getElementById('runSingleBtn');
const runBenchmarkBtn = document.getElementById('runBenchmarkBtn');
const resultTableBody = document.querySelector('#resultTable tbody');
const previewTableBody = document.querySelector('#previewTable tbody');

// Ini untuk load file dataset Spotify
csvFileInput.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;

    datasetStatus.textContent = 'Memuat dataset...';
    datasetStatus.style.color = '#f1c40f';

    Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: function (results) {
            rawDataset = results.data.filter(row => 
                row.track_name && 
                typeof row.popularity === 'number' && 
                typeof row.duration_ms === 'number' &&
                typeof row.tempo === 'number'
            );

            datasetStatus.textContent = `Berhasil memuat ${rawDataset.length.toLocaleString()} lagu`;
            datasetStatus.style.color = '#1DB954';
            inputSize.max = rawDataset.length;

            runSingleBtn.disabled = false;
            runBenchmarkBtn.disabled = false;
        },
        error: function (err) {
            datasetStatus.textContent = 'Gagal membaca CSV: ' + err.message;
            datasetStatus.style.color = '#e74c3c';
        }
    });
});

//
function partition(arr, low, high, key) {
    const pivot = arr[high][key];
    let i = low - 1;

    for (let j = low; j < high; j++) {
        if (arr[j][key] <= pivot) {
            i++;
            const temp = arr[i];
            arr[i] = arr[j];
            arr[j] = temp;
        }
    }

    const temp = arr[i + 1];
    arr[i + 1] = arr[high];
    arr[high] = temp;

    return i + 1;
}

//
function quickSortRecursive(arr, low, high, key) {
    if (low < high) {
        const pi = partition(arr, low, high, key);
        quickSortRecursive(arr, low, pi - 1, key);
        quickSortRecursive(arr, pi + 1, high, key);
    }
}

//
function quickSortIterative(arr, low, high, key) {
    const stack = new Array(high - low + 1);
    let top = -1;

    stack[++top] = low;
    stack[++top] = high;

    while (top >= 0) {
        high = stack[top--];
        low = stack[top--];

        const pi = partition(arr, low, high, key);

        if (pi - 1 > low) {
            stack[++top] = low;
            stack[++top] = pi - 1;
        }

        if (pi + 1 < high) {
            stack[++top] = pi + 1;
            stack[++top] = high;
        }
    }
}

//
function prepareSample(n, key, scenario) {
    let sample = rawDataset.slice(0, n).map(item => ({ ...item }));

    if (scenario === 'sorted') {
        // Mengurutkan data terlebih dahulu untuk memicu Worst Case O(n^2)
        sample.sort((a, b) => a[key] - b[key]);
    }
    return sample;
}

//
function executeTest(n, method, key, scenario) {
    let iterTime = null;
    let recTime = null;
    let sortedOutput = [];

    if (method === 'iterative' || method === 'both') {
        const dataIter = prepareSample(n, key, scenario);
        const startIter = performance.now();
        quickSortIterative(dataIter, 0, dataIter.length - 1, key);
        const endIter = performance.now();
        iterTime = parseFloat((endIter - startIter).toFixed(4));
        sortedOutput = dataIter;
    }

    if (method === 'recursive' || method === 'both') {
        const dataRec = prepareSample(n, key, scenario);
        const startRec = performance.now();
        try {
            quickSortRecursive(dataRec, 0, dataRec.length - 1, key);
            const endRec = performance.now();
            recTime = parseFloat((endRec - startRec).toFixed(4));
            sortedOutput = dataRec;
        } catch (e) {
            recTime = 'Stack Overflow';
        }
    }

    return { n, key, scenario, iterTime, recTime, sortedOutput };
}

// Button
runSingleBtn.addEventListener('click', () => {
    const n = parseInt(inputSize.value);
    if (isNaN(n) || n < 10 || n > rawDataset.length) {
        alert(`Masukkan ukuran n antara 10 hingga ${rawDataset.length}`);
        return;
    }

    const res = executeTest(n, methodSelect.value, sortColumn.value, scenarioSelect.value);
    benchmarkResults.push(res);
    renderTable();
    renderChart();
    renderPreview(res.sortedOutput, res.key);
});


runBenchmarkBtn.addEventListener('click', () => {
    const scenario = scenarioSelect.value;
    const key = sortColumn.value;
    const method = methodSelect.value;

    // Variasi ukuran n (dibatasi jika worst case agar browser tidak freeze/stack overflow)
    const sizes = scenario === 'sorted' 
        ? [100, 500, 1000, 2000, 3000, 4000, 5000] 
        : [100, 1000, 5000, 10000, 25000, 50000, 75000, 100000];

    benchmarkResults = [];
    let lastOutput = [];

    sizes.forEach(size => {
        if (size <= rawDataset.length) {
            const res = executeTest(size, method, key, scenario);
            benchmarkResults.push(res);
            if (res.sortedOutput.length > 0) lastOutput = res.sortedOutput;
        }
    });

    renderTable();
    renderChart();
    renderPreview(lastOutput, key);
});

// Render tabel perbandingan
function renderTable() {
    resultTableBody.innerHTML = '';

    benchmarkResults.forEach(row => {
        const tr = document.createElement('tr');
        const iterDisplay = row.iterTime !== null ? `${row.iterTime} ms` : '-';
        const recDisplay = row.recTime !== null ? (typeof row.recTime === 'number' ? `${row.recTime} ms` : row.recTime) : '-';

        let note = '-';
        if (typeof row.iterTime === 'number' && typeof row.recTime === 'number') {
            const diff = Math.abs(row.iterTime - row.recTime).toFixed(4);
            const faster = row.iterTime < row.recTime ? 'Iteratif lebih cepat' : 'Rekursif lebih cepat';
            note = `${faster} (${diff} ms)`;
        }

        tr.innerHTML = `
            <td>${row.n.toLocaleString()}</td>
            <td>${row.key} (${row.scenario === 'random' ? 'Average Case' : 'Worst Case'})</td>
            <td>${iterDisplay}</td>
            <td>${recDisplay}</td>
            <td>${note}</td>
        `;
        resultTableBody.appendChild(tr);
    });
}

// Render grafik Running Time
function renderChart() {
    const ctx = document.getElementById('runtimeChart').getContext('2d');

    if (runtimeChart) {
        runtimeChart.destroy();
    }

    const labels = benchmarkResults.map(r => r.n.toLocaleString());
    const iterData = benchmarkResults.map(r => typeof r.iterTime === 'number' ? r.iterTime : null);
    const recData = benchmarkResults.map(r => typeof r.recTime === 'number' ? r.recTime : null);

    runtimeChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Quick Sort Iteratif (ms)',
                    data: iterData,
                    borderColor: '#1DB954',
                    backgroundColor: 'rgba(29, 185, 84, 0.2)',
                    borderWidth: 2,
                    tension: 0.2
                },
                {
                    label: 'Quick Sort Rekursif (ms)',
                    data: recData,
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.2)',
                    borderWidth: 2,
                    tension: 0.2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    title: { display: true, text: 'Ukuran Input (n)', color: '#b3b3b3' },
                    ticks: { color: '#b3b3b3' },
                    grid: { color: '#282828' }
                },
                y: {
                    title: { display: true, text: 'Waktu Eksekusi (milidetik)', color: '#b3b3b3' },
                    ticks: { color: '#b3b3b3' },
                    grid: { color: '#282828' }
                }
            },
            plugins: {
                legend: { labels: { color: '#ffffff' } }
            }
        }
    });
}

// Preview hasil sort
function renderPreview(data, key) {
    previewTableBody.innerHTML = '';
    const top10 = data.slice(0, 10);

    top10.forEach((track, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${idx + 1}</td>
            <td>${track.track_name}</td>
            <td>${track.artists || '-'}</td>
            <td>${track.track_genre || '-'}</td>
            <td><strong>${track[key]}</strong></td>
        `;
        previewTableBody.appendChild(tr);
    });
}