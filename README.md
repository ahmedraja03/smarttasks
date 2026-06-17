# SmartTasks

A mobile task manager that uses a trained machine learning model to automatically classify tasks by energy level, mental load, and duration. Tasks are entered in natural language — the app extracts due dates, times, and recurrence from the text so you don't have to fill in fields manually.

## Tech Stack

- **Frontend:** React Native (Expo)
- **Backend:** Python (Flask), scikit-learn
- **Database:** MySQL

## Project Structure

```
smarttasks/
├── smarttasks-backend/    # Flask API + ML model
└── smarttasks-frontend/   # React Native (Expo) app
```

## Running Locally

### Prerequisites

- Python 3.9+
- Node.js + npm
- MySQL server
- Expo Go app on your phone (or an emulator)

### Backend

1. Create a MySQL database named `smarttasks` and set up the `tasks` table.

2. Create a `.env` file in `smarttasks-backend/` with your database credentials:
   ```
   DB_HOST=localhost
   DB_USER=your_mysql_user
   DB_PASSWORD=your_mysql_password
   DB_NAME=smarttasks
   ```

3. Install dependencies:
   ```bash
   pip install flask flask-cors joblib mysql-connector-python scikit-learn python-dotenv
   ```

4. Start the server:
   ```bash
   cd smarttasks-backend
   python app.py
   ```
   The API runs on `http://0.0.0.0:5000`.

### Frontend

1. Open `smarttasks-frontend/App.js` and update the `API` constant to your machine's local IP address:
   ```js
   const API = "http://<your-local-ip>:5000";
   ```

2. Install dependencies:
   ```bash
   cd smarttasks-frontend
   npm install
   ```

3. Start the app:
   ```bash
   npx expo start
   ```
   Scan the QR code with Expo Go to run it on your phone.
