import sqlite3
import json
import os

db_path = r"c:\Users\HP\fraud detection in transaction\backend\users.db"
out_path = r"c:\Users\HP\fraud detection in transaction\backend\users_data.json"

conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row
cursor = conn.cursor()

data = {}

# Fetch all users
cursor.execute("SELECT * FROM users")
data['users'] = [dict(row) for row in cursor.fetchall()]

# Fetch all transactions
cursor.execute("SELECT * FROM transactions")
data['transactions'] = [dict(row) for row in cursor.fetchall()]

conn.close()

# Export to JSON
with open(out_path, "w") as f:
    json.dump(data, f, indent=4)

print("Successfully exported all database records to users_data.json")
