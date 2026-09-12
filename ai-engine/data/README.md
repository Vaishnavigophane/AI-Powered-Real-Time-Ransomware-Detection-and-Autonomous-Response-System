# Dataset Directory

Place the RanDS dataset here.

## RanDS Dataset
- Website: https://ran-ds.com
- Contains: 104,616 ransomware samples, 533 families, 110,788 benign Windows samples
- Format: JSON files with 15 behavioral activity keys per sample

## Preprocessing
After downloading RanDS, run:
```bash
python preprocess_rands.py --input ./rands_raw --output ./rands_features.csv
```
This converts JSON behavioral data into the 16-feature CSV used by the model.

## Synthetic Data
If RanDS is not available, `train_model.py` automatically generates
synthetic training data for demonstration purposes.
