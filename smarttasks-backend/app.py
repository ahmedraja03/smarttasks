from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import mysql.connector
from datetime import datetime, timedelta
import re
import os
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

model = joblib.load("model.pkl")

config = {
    "host": os.getenv("DB_HOST"),
    "user": os.getenv("DB_USER"),
    "password": os.getenv("DB_PASSWORD"),
    "database": os.getenv("DB_NAME")
}

weekdays = {
    'monday': 0, 'tuesday': 1, 'wednesday': 2,
    'thursday': 3, 'friday': 4, 'saturday': 5, 'sunday': 6
}

time_aliases = {
    "early morning": "06:00",
    "morning": "08:00",
    "noon": "12:00",
    "afternoon": "13:00",
    "late afternoon": "15:00",
    "evening": "18:00",
    "late evening": "21:00",
    "night": "22:00"
}

def get_connection():
    return mysql.connector.connect(**config)

def delete_old_tasks():
    todays_date = datetime.now().date()
    two_days_ago = todays_date - timedelta(days=2)

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        DELETE FROM tasks
        WHERE
            (completed = 1 AND due_date < %s)
            OR
            (completed = 0 AND due_date < %s)
    """, (two_days_ago, todays_date))
    conn.commit()
    cursor.close()
    conn.close()


def regen_recurring_tasks():
    todays_date = datetime.now().date()

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute("SELECT * FROM tasks WHERE recurrence IS NOT NULL")
    recurring_tasks = cursor.fetchall()

    for task in recurring_tasks:
        task_due = task["due_date"]
        recur_rule = task["recurrence"]
        if not task_due or task_due >= todays_date:
            continue

        next_due_date = None
        if recur_rule == "every day":
            next_due_date = task_due + timedelta(days=1)
        elif recur_rule == "every other day":
            next_due_date = todays_date + timedelta(days=2)
        elif recur_rule == "every week":
            next_due_date = todays_date + timedelta(days=7)
        elif recur_rule == "every other week":
            next_due_date = todays_date + timedelta(days=14)
        elif recur_rule in weekdays:
            diff_days = (weekdays[recur_rule] - todays_date.weekday() + 7) % 7
            diff_days = diff_days or 7
            next_due_date = todays_date + timedelta(days=diff_days)

        if next_due_date:
            cursor.execute("""
                INSERT INTO tasks (task_text, energy_level, mental_load_level, duration_level, due_date, due_time, recurrence)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
            """, (
                task["task_text"], task["energy_level"], task["mental_load_level"],
                task["duration_level"], next_due_date, task["due_time"], task["recurrence"]
            ))
            cursor.execute("DELETE FROM tasks WHERE id = %s", (task["id"],))

    conn.commit()
    cursor.close()
    conn.close()


def extract_recurrence(text):
    text = text.lower()
    if "every other day" in text:
        return "every other day"
    if "every day" in text or "everyday" in text:
        return "every day"
    if "every other week" in text:
        return "every other week"
    if "every week" in text:
        return "every week"
    for day in weekdays.keys():
        if f"every {day}" in text:
            return f"every {day}"
    return None


def extract_due_date_and_time(text):
    lowered_text = text.lower()
    today_date = datetime.today().date()
    due_date = None
    due_time = None
    recurrence = None

    if "every day" in lowered_text or "everyday" in lowered_text:
        recurrence = "every day"
        due_date = today_date
    elif "every other day" in lowered_text:
        recurrence = "every other day"
        due_date = today_date + timedelta(days=2)
    elif "every week" in lowered_text:
        recurrence = "every week"
        due_date = today_date + timedelta(days=7)
    elif "every other week" in lowered_text:
        recurrence = "every other week"
        due_date = today_date + timedelta(days=14)
    for day, num in weekdays.items():
        if f"every {day}" in lowered_text:
            recurrence = f"every {day}"
            days_until = (num - today_date.weekday() + 7) % 7 or 7
            due_date = today_date + timedelta(days=days_until)
            break

    if not recurrence:
        if "today" in lowered_text:
            due_date = today_date
        elif "tomorrow" in lowered_text:
            due_date = today_date + timedelta(days=1)
        for day, num in weekdays.items():
            if f"next {day}" in lowered_text:
                days_until = ((num - today_date.weekday() + 7) % 7) + 7
                due_date = today_date + timedelta(days=days_until)
                break
            elif day in lowered_text:
                days_delay = (num - today_date.weekday() + 7) % 7 or 7
                due_date = today_date + timedelta(days=days_delay)
                break
        if "next week" in lowered_text:
            due_date = today_date + timedelta(days=7)
        if "this weekend" in lowered_text or "on the weekend" in lowered_text:
            due_date = today_date + timedelta((5 - today_date.weekday()) % 7)
        if "next weekend" in lowered_text:
            due_date = today_date + timedelta(((5 - today_date.weekday()) % 7) + 7)
        date_match = re.search(r'\b(\d{1,2})/(\d{1,2})\b', lowered_text)
        if date_match:
            month, day = int(date_match.group(1)), int(date_match.group(2))
            year = today_date.year
            try:
                parsed_date = datetime(year, month, day).date()
                if parsed_date < today_date:
                    parsed_date = datetime(year + 1, month, day).date()
                due_date = parsed_date
            except ValueError:
                pass

    for alias_str, time_val in time_aliases.items():
        if alias_str in lowered_text:
            due_time = time_val

    time_regex = re.search(r'\b(\d{1,2})(:(\d{2}))?\s?(am|pm)\b', lowered_text)
    if time_regex:
        hr = int(time_regex.group(1))
        min_val = int(time_regex.group(3) or 0)
        period = time_regex.group(4)
        if period == "pm" and hr < 12:
            hr += 12
        if period == "am" and hr == 12:
            hr = 0
        due_time = f"{hr:02}:{min_val:02}"

    at_regex = re.search(r'\bat\s+(\d{1,2})\b', lowered_text)
    if at_regex and not due_time:
        try:
            hr = int(at_regex.group(1))
            if 0 <= hr <= 23:
                current_hr = datetime.now().hour
                if (1 <= hr <= 11) and (abs(hr - current_hr) > abs((hr + 12) - current_hr)):
                    hr += 12
            else:
                hr = 23
            due_time = f"{hr:02}:00"
        except Exception:
            due_time = "23:59"

    if not due_date:
        due_date = today_date
    if not due_time:
        due_time = "23:59"

    return (str(due_date), due_time, recurrence)


@app.route("/classify", methods=["POST"])
def classify():
    data = request.get_json()
    task_text = data.get("task", "")
    try:
        energy, duration, mental = model.predict([task_text])[0]
        due_date, due_time, recurrence = extract_due_date_and_time(task_text)

        cleaned_text = re.sub(
            r'\b(today|tomorrow|next week|next weekend|this weekend|(?<!every\s)(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|at \d{1,2}(:\d{2})?\s?(am|pm)?|\d{1,2}/\d{1,2})\b',
            '', task_text, flags=re.IGNORECASE
        )
        cleaned_text = re.sub(r'\s+', ' ', cleaned_text).strip()

        return jsonify({
            "energy_level": energy,
            "duration_level": duration,
            "mental_load_level": mental,
            "due_date": due_date,
            "due_time": due_time,
            "recurrence": recurrence,
            "cleaned_text": cleaned_text
        })
    except Exception as e:
        print("Error:", e)
        return jsonify({"error": "Failed to process task."}), 400


@app.route("/tasks")
def get_tasks():
    todays_date = datetime.now().date()

    conn = get_connection()
    cursor = conn.cursor(dictionary=True)

    cursor.execute("""
        SELECT * FROM tasks
        WHERE completed = 0
        OR (completed = 1 AND due_date >= %s)
        ORDER BY completed, due_date, due_time
    """, (todays_date - timedelta(days=1),))

    tasks_list = cursor.fetchall()
    cursor.close()
    conn.close()

    for task in tasks_list:
        task_time = task.get("due_time")
        if isinstance(task_time, timedelta):
            total_secs = task_time.total_seconds()
            hrs = int(total_secs // 3600)
            mins = int((total_secs % 3600) // 60)
            task_time = f"{hrs:02d}:{mins:02d}"
            task["due_time"] = task_time

        if isinstance(task_time, str) and task_time not in ("", "0"):
            try:
                parsed_dt = datetime.strptime(task_time, "%H:%M:%S")
            except ValueError:
                try:
                    parsed_dt = datetime.strptime(task_time, "%H:%M")
                except ValueError:
                    parsed_dt = None

            if parsed_dt:
                task["due_time"] = parsed_dt.strftime("%I:%M %p")

        if not task.get("due_time") or task["due_time"] in ("", "0"):
            task["due_time"] = None

    return jsonify(tasks_list)


@app.route("/recurring")
def get_recurring_tasks():
    delete_old_tasks()
    regen_recurring_tasks()
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute("SELECT * FROM tasks WHERE recurrence IS NOT NULL AND recurrence != ''")
    tasks = cursor.fetchall()
    cursor.close()
    conn.close()

    for task in tasks:
        current_time = task.get("due_time")
        if not current_time:
            task["due_time"] = "23:59"
            continue

        if isinstance(current_time, timedelta):
            tot_sec = current_time.total_seconds()
            hrs = int(tot_sec // 3600)
            mins = int((tot_sec % 3600) // 60)
            task["due_time"] = f"{hrs:02d}:{mins:02d}"
            continue

        if isinstance(current_time, str):
            current_time = current_time.strip()
            if current_time in ("", "0"):
                task["due_time"] = "23:59"
                continue

            try:
                dt_obj = datetime.strptime(current_time, "%H:%M:%S")
                task["due_time"] = dt_obj.strftime("%I:%M %p")
                continue
            except ValueError:
                pass

            try:
                dt_obj = datetime.strptime(current_time, "%H:%M")
                task["due_time"] = dt_obj.strftime("%I:%M %p")
                continue
            except ValueError:
                pass

            try:
                dt_obj = datetime.strptime(current_time, "%I:%M %p")
                task["due_time"] = current_time
                continue
            except ValueError:
                pass

            task["due_time"] = "23:59"

    return jsonify(tasks)


@app.route("/tasks", methods=["POST"])
def add_task():
    data = request.get_json()
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO tasks (task_text, energy_level, mental_load_level, duration_level, due_date, due_time, recurrence)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
    """, (
        data.get("text"),
        data.get("energy_level"),
        data.get("mental_load_level"),
        data.get("duration_level"),
        data.get("due_date"),
        data.get("due_time"),
        data.get("recurrence")
    ))
    conn.commit()
    cursor.close()
    conn.close()
    return jsonify({"status": "success"}), 201


@app.route("/tasks/<int:task_id>", methods=["DELETE"])
def delete_task(task_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM tasks WHERE id = %s", (task_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return jsonify({"status": "deleted"})


@app.route("/tasks/<int:task_id>", methods=["PUT"])
def update_task(task_id):
    data = request.get_json()
    conn = get_connection()
    cursor = conn.cursor()
    due_time = data.get("due_time")
    if due_time:
        try:
            dt_obj = datetime.strptime(due_time.strip(), "%I:%M %p")
            due_time_24 = dt_obj.strftime("%H:%M:%S")
        except ValueError:
            due_time_24 = None
    else:
        due_time_24 = None
    cursor.execute("""
        UPDATE tasks SET
            energy_level = %s,
            mental_load_level = %s,
            duration_level = %s,
            due_date = %s,
            due_time = %s,
            completed = %s
        WHERE id = %s
    """, (
        data.get("energy_level"),
        data.get("mental_load_level"),
        data.get("duration_level"),
        data.get("due_date"),
        due_time_24,
        data.get("completed", False),
        task_id
    ))
    conn.commit()
    cursor.close()
    conn.close()
    return jsonify({"status": "updated"})


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0")
