"""
RanDS Dataset Preprocessor
Converts raw RanDS JSON behavioral files into a flat CSV feature matrix
that can be loaded by train_model.py.

Usage:
    python preprocess_rands.py --input ./rands_raw --output ./data/rands_features.csv

RanDS JSON keys used:
    registry_keys_set, files_created, files_deleted, files_written,
    files_read, files_renamed, network_ip, dns, executed_commands,
    mutexes, processes, modules_loaded, api_calls, regkeys_opened, regkeys_read
"""

import os
import json
import argparse
import csv
from pathlib import Path


def extract_features(behavior: dict, label: int) -> list:
    """Extract 16 behavioral features from a RanDS JSON record."""

    def count(key):
        v = behavior.get(key, [])
        return len(v) if isinstance(v, list) else int(v or 0)

    files_created  = count('files_created')
    files_written  = count('files_written')
    files_deleted  = count('files_deleted')
    files_renamed  = count('files_renamed')

    # Suspicious extensions
    susp_exts = {'.encrypted', '.locked', '.crypto', '.enc', '.ransom',
                 '.wncry', '.zepto', '.locky', '.cerber', '.crypt'}
    all_files = (
        behavior.get('files_created', []) +
        behavior.get('files_renamed', []) +
        behavior.get('files_written', [])
    )
    susp_ext_count = sum(
        1 for f in all_files
        if isinstance(f, str) and os.path.splitext(f)[1].lower() in susp_exts
    )

    proc_created    = count('processes')
    proc_terminated = 0  # not in RanDS
    suspicious_proc = count('executed_commands')
    avg_cpu         = 0.0
    avg_mem         = 0.0

    new_connections   = count('network_ip')
    unique_remote_ips = len(set(behavior.get('network_ip', [])))

    reg_added    = count('registry_keys_set')
    reg_modified = count('regkeys_opened')

    total_file_ops = files_created + files_written + files_deleted + files_renamed + 1
    deletion_ratio = files_deleted / total_file_ops
    rename_ratio   = files_renamed / total_file_ops

    return [
        files_created, files_written, files_deleted, files_renamed,
        susp_ext_count,
        proc_created, proc_terminated, suspicious_proc,
        avg_cpu, avg_mem,
        new_connections, unique_remote_ips,
        reg_added, reg_modified,
        deletion_ratio, rename_ratio,
        label,
    ]


HEADER = [
    'file_created', 'file_modified', 'file_deleted', 'file_renamed',
    'suspicious_ext_count',
    'proc_created', 'proc_terminated', 'suspicious_proc_count',
    'avg_cpu_percent', 'avg_memory_mb',
    'new_connections', 'unique_remote_ips',
    'registry_added', 'registry_modified',
    'deletion_ratio', 'rename_ratio',
    'label',
]


def process_directory(input_dir: str, label: int, rows: list, max_samples: int = None):
    path = Path(input_dir)
    count = 0
    for json_file in path.rglob('*.json'):
        if max_samples and count >= max_samples:
            break
        try:
            with open(json_file, encoding='utf-8', errors='ignore') as f:
                data = json.load(f)
            behavior = data.get('behavior', data)
            rows.append(extract_features(behavior, label))
            count += 1
        except Exception:
            pass
    print(f"  Processed {count} files from {input_dir} (label={label})")


def main():
    parser = argparse.ArgumentParser(description='Preprocess RanDS dataset to CSV')
    parser.add_argument('--input', required=True, help='Root directory of RanDS raw data')
    parser.add_argument('--output', default='data/rands_features.csv')
    parser.add_argument('--max-per-class', type=int, default=None)
    args = parser.parse_args()

    ransomware_dir = os.path.join(args.input, 'ransomware')
    benign_dir     = os.path.join(args.input, 'benign')

    rows = []

    if os.path.exists(ransomware_dir):
        print('[*] Processing ransomware samples...')
        process_directory(ransomware_dir, 1, rows, args.max_per_class)
    else:
        print(f'[!] Ransomware dir not found: {ransomware_dir}')

    if os.path.exists(benign_dir):
        print('[*] Processing benign samples...')
        process_directory(benign_dir, 0, rows, args.max_per_class)
    else:
        print(f'[!] Benign dir not found: {benign_dir}')

    if not rows:
        print('[!] No data found. Check your --input path.')
        return

    os.makedirs(os.path.dirname(args.output) or '.', exist_ok=True)
    with open(args.output, 'w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(HEADER)
        writer.writerows(rows)

    print(f'[*] Saved {len(rows)} samples to {args.output}')


if __name__ == '__main__':
    main()
