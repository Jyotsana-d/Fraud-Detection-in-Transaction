import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, precision_score, recall_score, f1_score
import joblib
import json
import kagglehub
import os

def generate_and_train():
    print("Downloading PaySim dataset using kagglehub...")
    path = kagglehub.dataset_download("mtalaltariq/paysim-data")
    csv_file = [f for f in os.listdir(path) if f.endswith('.csv')][0]
    csv_path = os.path.join(path, csv_file)
    
    print(f"Loading dataset from {csv_path}...")
    df_full = pd.read_csv(csv_path)
    
    print("Sampling dataset to optimize training...")
    # Keep all frauds
    df_fraud = df_full[df_full['isFraud'] == 1]
    # Sample 100,000 legitimate transactions to balance performance and accuracy
    df_legit = df_full[df_full['isFraud'] == 0].sample(n=100000, random_state=42)
    
    # Combine and shuffle
    df = pd.concat([df_legit, df_fraud]).sample(frac=1, random_state=42).reset_index(drop=True)
    
    print("Engineering features...")
    # Expand 'type' into binary indicators correctly
    df['type_TRANSFER'] = (df['type'] == 'TRANSFER').astype(int)
    df['type_CASH_OUT'] = (df['type'] == 'CASH_OUT').astype(int)
    
    # The frontend and prediction endpoint expect exact column matching:
    feature_cols = ['amount', 'oldbalanceOrg', 'newbalanceOrig', 'oldbalanceDest', 'newbalanceDest', 'type_TRANSFER', 'type_CASH_OUT']
    X = df[feature_cols]
    y = df['isFraud']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    print("Training Random Forest Classifier...")
    model = RandomForestClassifier(n_estimators=50, random_state=42)
    model.fit(X_train, y_train)
    
    print("Evaluating Model...")
    y_pred = model.predict(X_test)
    
    # Calculate metrics
    cm = confusion_matrix(y_test, y_pred)
    precision = precision_score(y_test, y_pred)
    recall = recall_score(y_test, y_pred)
    f1 = f1_score(y_test, y_pred)
    report = classification_report(y_test, y_pred, output_dict=True)
    
    feature_importances = model.feature_importances_
    features = list(X.columns)
    
    fraud_distribution = y.value_counts().to_dict()
    
    # Format for JSON
    metrics_data = {
        "confusion_matrix": {
            "tn": int(cm[0][0]),
            "fp": int(cm[0][1]),
            "fn": int(cm[1][0]),
            "tp": int(cm[1][1])
        },
        "scores": {
            "precision": float(precision),
            "recall": float(recall),
            "f1_score": float(f1)
        },
        "feature_importance": [
            {"name": features[i], "value": float(feature_importances[i])} for i in range(len(features))
        ],
        "distribution": {
            "legitimate": int(fraud_distribution.get(0, 0)),
            "fraud": int(fraud_distribution.get(1, 0))
        },
        "report": {
            "accuracy": report["accuracy"],
            "legit_f1": report.get("0", report.get("0.0", {})).get("f1-score", 0),
            "fraud_f1": report.get("1", report.get("1.0", {})).get("f1-score", 0)
        }
    }
    
    with open("metrics.json", "w") as f:
        json.dump(metrics_data, f, indent=4)
        
    print("Saving model to fraud_model.joblib...")
    joblib.dump(model, 'fraud_model.joblib')
    print("Done!")

if __name__ == "__main__":
    generate_and_train()
