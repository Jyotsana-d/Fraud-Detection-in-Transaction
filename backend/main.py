from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import joblib
import pandas as pd
import os
import json
import uuid
from database import init_db, create_user, verify_user, save_transaction, get_transactions

app = FastAPI(title="Fraud Detection API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model_path = os.path.join(os.path.dirname(__file__), "fraud_model.joblib")
model = None

@app.on_event("startup")
def startup_event():
    init_db()
    global model
    if os.path.exists(model_path):
        model = joblib.load(model_path)
    else:
        print(f"Warning: {model_path} not found. Run model_pipeline.py first.")

class UserCreate(BaseModel):
    username: str
    password: str

class UserLogin(BaseModel):
    username: str
    password: str

class Transaction(BaseModel):
    username: str
    amount: float
    oldbalanceOrg: float
    newbalanceOrig: float
    oldbalanceDest: float
    newbalanceDest: float
    type: str

@app.post("/signup")
def signup(user: UserCreate):
    if create_user(user.username, user.password):
        return {"message": "User created successfully"}
    raise HTTPException(status_code=400, detail="Username already exists")

@app.post("/login")
def login(user: UserLogin):
    if verify_user(user.username, user.password):
        return {"message": "Login successful"}
    raise HTTPException(status_code=401, detail="Invalid username or password")

@app.post("/predict")
def predict_fraud(transaction: Transaction):
    if model is None:
        raise HTTPException(status_code=500, detail="Model is not loaded")
    
    type_transfer = 1 if transaction.type == "TRANSFER" else 0
    type_cash_out = 1 if transaction.type == "CASH_OUT" else 0
    
    features = {
        'amount': [transaction.amount],
        'oldbalanceOrg': [transaction.oldbalanceOrg],
        'newbalanceOrig': [transaction.newbalanceOrig],
        'oldbalanceDest': [transaction.oldbalanceDest],
        'newbalanceDest': [transaction.newbalanceDest],
        'type_TRANSFER': [type_transfer],
        'type_CASH_OUT': [type_cash_out]
    }
    
    df = pd.DataFrame(features)
    
    # Use probability for more sensitive detection
    probabilities = model.predict_proba(df)[0]
    ml_prob = probabilities[1]
    
    # Initial prediction based on a slightly lower threshold than 0.5 for better sensitivity
    prediction = 1 if ml_prob > 0.3 else 0
    
    reason = ""
    if prediction == 1:
        reason = "AI Model detected high-risk anomalous patterns."
        
    # Apply business logic rules to catch obvious manual fraud testing
    if prediction == 0:
        # Rule 4: Mathematical inconsistency (e.g. random manual testing numbers) applies to ALL types
        if transaction.oldbalanceOrg > 0 and abs((transaction.oldbalanceOrg - transaction.newbalanceOrig) - transaction.amount) > 1:
            prediction = 1
            reason = "Mathematical inconsistency in entered balances."
        # Rule 5: Trying to send more than available applies to ALL types
        elif transaction.amount > transaction.oldbalanceOrg and transaction.oldbalanceOrg > 0:
            prediction = 1
            reason = "Attempted to transfer more than available balance."
        # Rule 6: New Fraud Trend - Large transfer leaving a very small balance
        elif transaction.amount > 20000 and 0 < transaction.newbalanceOrig <= 500:
            prediction = 1
            reason = "Suspicious behavior: Large transfer leaving a suspiciously small remaining balance."
            
        if prediction == 0 and transaction.type in ["TRANSFER", "CASH_OUT", "PAYMENT"]:
            # Rule 1: Moderately large amounts are suspicious in a demo
            if transaction.amount > 50000:
                prediction = 1
                reason = "Transaction amount exceeds typical safety threshold (> ₹50,000)."
            # Rule 2: Transferring entire balance
            elif transaction.amount > 0 and transaction.amount == transaction.oldbalanceOrg and transaction.newbalanceOrig == 0:
                prediction = 1
                reason = "Suspicious account clearing (emptying entire balance)."
    
    # Save the transaction history permanently
    save_transaction(
        transaction.username,
        transaction.amount,
        transaction.oldbalanceOrg,
        transaction.newbalanceOrig,
        transaction.oldbalanceDest,
        transaction.newbalanceDest,
        transaction.type,
        int(prediction)
    )
    
    return {
        "is_fraud": bool(prediction),
        "reason": reason if bool(prediction) else ""
    }

@app.get("/history/{username}")
def get_user_history(username: str):
    return {"history": get_transactions(username)}
@app.get("/metrics")
def get_metrics():
    metrics_file = os.path.join(os.path.dirname(__file__), "metrics.json")
    if os.path.exists(metrics_file):
        with open(metrics_file, "r") as f:
            return json.load(f)
    raise HTTPException(status_code=404, detail="Metrics not found")

@app.post("/upload_csv")
def upload_csv(file: UploadFile = File(...)):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed")
    
    if model is None:
        raise HTTPException(status_code=500, detail="Model is not loaded")
    
    try:
        df = pd.read_csv(file.file)
        
        # We need specific columns. Let's make sure they exist, or at least process the ones we can.
        # If the file is raw paysim data, it will have 'type', 'amount', 'oldbalanceOrg', 'newbalanceOrig', etc.
        required_cols = ['amount', 'oldbalanceOrg', 'newbalanceOrig', 'oldbalanceDest', 'newbalanceDest']
        
        missing_cols = [col for col in required_cols if col not in df.columns]
        if missing_cols:
            raise HTTPException(status_code=400, detail=f"Missing columns: {missing_cols}")
            
        # Process 'type' if it exists, otherwise assume 0s
        if 'type' in df.columns:
            df['type_TRANSFER'] = (df['type'] == 'TRANSFER').astype(int)
            df['type_CASH_OUT'] = (df['type'] == 'CASH_OUT').astype(int)
        else:
            if 'type_TRANSFER' not in df.columns:
                df['type_TRANSFER'] = 0
            if 'type_CASH_OUT' not in df.columns:
                df['type_CASH_OUT'] = 0

        feature_cols = ['amount', 'oldbalanceOrg', 'newbalanceOrig', 'oldbalanceDest', 'newbalanceDest', 'type_TRANSFER', 'type_CASH_OUT']
        X = df[feature_cols]
        
        # Predict
        predictions = model.predict(X)
        df['Prediction'] = predictions
        
        counts = df['Prediction'].value_counts().to_dict()
        legit_count = int(counts.get(0, 0))
        fraud_count = int(counts.get(1, 0))
        
        fraud_df = df[df['Prediction'] == 1]
        
        # Prepare top 100 frauds for UI
        # We drop prediction column for display if we want, or keep it.
        top_frauds = fraud_df.head(100).to_dict(orient="records")
        
        # Save to reports directory
        reports_dir = os.path.join(os.path.dirname(__file__), "reports")
        os.makedirs(reports_dir, exist_ok=True)
        
        report_id = str(uuid.uuid4())
        full_path = os.path.join(reports_dir, f"{report_id}_full.csv")
        fraud_path = os.path.join(reports_dir, f"{report_id}_fraud.csv")
        
        df.to_csv(full_path, index=False)
        fraud_df.to_csv(fraud_path, index=False)
        
        return {
            "metrics": {
                "legitimate": legit_count,
                "fraud": fraud_count
            },
            "top_frauds": top_frauds,
            "report_id": report_id
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/download/full/{report_id}")
def download_full(report_id: str):
    file_path = os.path.join(os.path.dirname(__file__), "reports", f"{report_id}_full.csv")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path=file_path, filename=f"full_report_{report_id}.csv", media_type="text/csv")

@app.get("/download/fraud/{report_id}")
def download_fraud(report_id: str):
    file_path = os.path.join(os.path.dirname(__file__), "reports", f"{report_id}_fraud.csv")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path=file_path, filename=f"fraud_report_{report_id}.csv", media_type="text/csv")
