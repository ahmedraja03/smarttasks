import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, Button, ScrollView,
  StyleSheet, TouchableOpacity, Alert
} from 'react-native';
import axios from 'axios';
import { FontAwesome } from '@expo/vector-icons';

export default function App() {
  const [task, setTask] = useState('');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editedFields, setEditedFields] = useState({});
  const [activeTab, setActiveTab] = useState('Tasks');
  const [recurringTasks, setRecurringTasks] = useState([]);
  const [amPm, setAmPm] = useState('AM');

  // Replace with your machine's local IP address — must be updated to run the project locally
  const API = "http://192.168.0.31:5000";

  useEffect(() => {
    fetch(`${API}/tasks`)
      .then(res => res.json())
      .then(data => setTasks(data));

    fetch(`${API}/recurring`)
      .then(res => res.json())
      .then(data => setRecurringTasks(data));
  }, []);

  const fetchTasks = async () => {
    const res = await axios.get(`${API}/tasks`);
    setTasks(res.data);
  };

  const classifyTask = async () => {
    if (!task.trim()) return;
    setLoading(true);
    try {
      const res = await axios.post(`${API}/classify`, { task: task.trim() });

      const payload = {
        text: res.data.cleaned_text || task.trim(),
        due_date: res.data.due_date || null,
        due_time: res.data.due_time || null,
        energy_level: res.data.energy_level,
        duration_level: res.data.duration_level,
        mental_load_level: res.data.mental_load_level,
        recurrence: res.data.recurrence || null,
        completed: false
      };

      await axios.post(`${API}/tasks`, payload);
      setTask('');
      fetchTasks();

      if (payload.recurrence) {
        const recurringRes = await axios.get(`${API}/recurring`);
        setRecurringTasks(recurringRes.data);
      }
    } catch {
      alert("Failed to classify task. Try rephrasing or use a valid date.");
    }
    setLoading(false);
  };

  const toggleCompleted = async (id, currentStatus) => {
    const task = tasks.find(t => t.id === id);

    let dueDateStr = task.due_date;

    if (typeof dueDateStr === 'string') {
      const d = new Date(dueDateStr);
      d.setDate(d.getDate() + 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      dueDateStr = `${yyyy}-${mm}-${dd}`;
    }

    await axios.put(`${API}/tasks/${id}`, {
      task_text: task.task_text,
      due_date: dueDateStr,
      due_time: task.due_time,
      energy_level: task.energy_level,
      mental_load_level: task.mental_load_level,
      duration_level: task.duration_level,
      completed: !currentStatus
    });

    fetchTasks();
  };

  const [sortOption, setSortOption] = useState("time");
  const [sortDirection, setSortDirection] = useState("asc");

  const deleteTask = async (id) => {
    await axios.delete(`${API}/tasks/${id}`);
    fetchTasks();
  };

  const saveEdit = async (id) => {
    const isRecurring = activeTab === "Recurring";

    if (!isRecurring) {
      const { mm, dd, yyyy, hh, min } = editedFields;
      if (!mm || !dd || !yyyy || !hh || !min) {
        Alert.alert("Invalid input", "Please fill all date and time fields.");
        return;
      }

      const dateObj = new Date(`${yyyy}-${mm}-${dd}`);
      dateObj.setDate(dateObj.getDate() + 1);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      dateObj.setHours(0, 0, 0, 0);

      if (dateObj < today) {
        Alert.alert("Invalid date", "You can't choose a date in the past.");
        return;
      }

      const date = `${yyyy}-${mm}-${dd}`;
      const time = `${hh}:${min} ${amPm}`;

      await axios.put(`${API}/tasks/${id}`, {
        due_date: date,
        due_time: time,
        energy_level: editedFields.energy_level,
        mental_load_level: editedFields.mental_load_level,
        duration_level: editedFields.duration_level
      });
    } else {
      await axios.put(`${API}/tasks/${id}`, {
        energy_level: editedFields.energy_level,
        mental_load_level: editedFields.mental_load_level,
        duration_level: editedFields.duration_level
      });
    }

    setEditingId(null);
    setEditedFields({});
    fetchTasks();
  };

  const formatHeading = (dateStr) => {
    if (!dateStr) return "Today";
    const today = new Date();
    const taskDate = new Date(dateStr);
    taskDate.setDate(taskDate.getDate() + 1);
    const diffDays = Math.floor((taskDate - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays >= 2 && diffDays <= 6) {
      return taskDate.toLocaleDateString('en-US', { weekday: 'long' });
    }
    return taskDate.toLocaleDateString('en-US');
  };

  const formatTime = (timeStr) => {
    if (!timeStr || typeof timeStr !== "string") return 'N/A';

    timeStr = timeStr.trim();
    if (timeStr === "0") return 'N/A';

    if (timeStr.match(/^\d{1,2}:\d{2}\s?(AM|PM)$/i)) {
      return timeStr.toUpperCase();
    }

    if (/^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)) {
      const [hour, minute] = timeStr.split(':').slice(0, 2);
      let h = parseInt(hour, 10);
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `${String(h).padStart(2, '0')}:${minute} ${ampm}`;
    }

    return 'N/A';
  };

  const grouped = {};
  tasks.forEach(task => {
    const heading = formatHeading(task.due_date);
    if (!grouped[heading]) grouped[heading] = [];
    grouped[heading].push(task);
  });

  const ordered = Object.keys(grouped).sort((a, b) => {
    const toDate = (label) => {
      const today = new Date();
      if (label === "Today") return today;
      if (label === "Tomorrow") return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
      const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      if (days.includes(label)) {
        const now = today.getDay();
        const target = days.indexOf(label);
        const offset = (target - now + 7) % 7;
        return new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      }
      return new Date(label);
    };
    return toDate(a) - toDate(b);
  });

  const calculateDaysLeft = (due_date) => {
    const today = new Date();
    const taskDate = new Date(due_date);
    taskDate.setDate(taskDate.getDate() + 1);
    const diff = Math.floor((taskDate - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    return diff >= 0 ? diff : 0;
  };

  const renderLevelButtons = (field, options) => (
    <View style={{ flexDirection: 'row', marginBottom: 5 }}>
      {options.map(opt => (
        <TouchableOpacity
          key={opt}
          style={{
            padding: 5,
            borderWidth: 1,
            marginRight: 5,
            borderColor: editedFields[field] === opt ? 'black' : '#aaa',
            backgroundColor: editedFields[field] === opt ? '#ddd' : '#f9f9f9'
          }}
          onPress={() => setEditedFields({ ...editedFields, [field]: opt })}
        >
          <Text>{opt}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const recurrenceOrder = [
    "every day", "everyday",
    "every sunday", "every monday", "every tuesday", "every wednesday",
    "every thursday", "every friday", "every saturday",
    "every other day", "every week", "every other week"
  ];

  const groupedRecurring = {};
  recurringTasks.forEach(t => {
    let r = (t.recurrence || "").toLowerCase().replace(/_/g, " ").trim();

    if (r === "everyday") r = "every day";

    const matchedKey = recurrenceOrder.find(label => label === r);
    const key = matchedKey || "Other";

    if (!groupedRecurring[key]) groupedRecurring[key] = [];
    groupedRecurring[key].push(t);
  });

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={styles.topBlock}>
        <Text style={styles.title}>SmartTasks</Text>
        <TextInput
          style={styles.inputBar}
          placeholder="Enter your task..."
          placeholderTextColor="#999"
          value={task}
          onChangeText={setTask}
          autoFocus
        />
        <Button
          title={loading ? "Classifying..." : "Classify Task"}
          onPress={classifyTask}
          disabled={loading}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 10 }}>
          {["time", "energy_level", "mental_load_level", "duration_level"].map(option => (
            <TouchableOpacity
              key={option}
              style={{
                padding: 6,
                marginRight: 5,
                marginTop: 5,
                borderWidth: 1,
                borderColor: sortOption === option ? "#000" : "#ccc",
                backgroundColor: sortOption === option ? "#ddd" : "#fff",
                borderRadius: 5
              }}
              onPress={() => {
                if (sortOption === option) {
                  setSortDirection(sortDirection === "asc" ? "desc" : "asc");
                } else {
                  setSortOption(option);
                  setSortDirection("asc");
                }
              }}
            >
              <Text style={{ color: "#000" }}>
                {option === "time" ? "🕒 Time" :
                option === "energy_level" ? "⚡ Energy" :
                option === "mental_load_level" ? "🧠 Mental" :
                "⏱️ Duration"}
                {sortOption === option && option !== "time" ? (sortDirection === "asc" ? " ↑" : " ↓") : ""}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 10 }}>
        <TouchableOpacity
          onPress={() => setActiveTab("Tasks")}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 20,
            borderBottomWidth: 2,
            borderBottomColor: activeTab === "Tasks" ? "#000" : "#ccc"
          }}
        >
          <Text style={{ fontWeight: activeTab === "Tasks" ? "bold" : "normal" }}>Tasks</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab("Recurring")}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 20,
            borderBottomWidth: 2,
            borderBottomColor: activeTab === "Recurring" ? "#000" : "#ccc"
          }}
        >
          <Text style={{ fontWeight: activeTab === "Recurring" ? "bold" : "normal" }}>Recurring Tasks</Text>
        </TouchableOpacity>
      </View>

      {activeTab === "Tasks" ? (
        <ScrollView contentContainerStyle={styles.scroll}>
        {ordered.map(label => (
          <View key={label}>
            <Text style={styles.header}>{label}</Text>
            {grouped[label]
              .sort((a, b) => {
                const levelOrder = { Low: 0, Medium: 1, High: 2 };
                const durationOrder = { Short: 0, Medium: 1, Long: 2 };

                if (sortOption === "time") {
                  const toMinutes = t => {
                    if (!t) return 1440;
                    let [time, meridian] = t.split(' ');
                    let [h, m] = time.split(':').map(Number);
                    if (meridian === 'PM' && h !== 12) h += 12;
                    if (meridian === 'AM' && h === 12) h = 0;
                    return h * 60 + m;
                  };
                  return toMinutes(a.due_time) - toMinutes(b.due_time);
                }

                const getValue = (task, key) => {
                  if (key === "energy_level" || key === "mental_load_level") {
                    return levelOrder[task[key]] ?? 1;
                  }
                  if (key === "duration_level") {
                    return durationOrder[task[key]] ?? 1;
                  }
                  return 0;
                };

                const valA = getValue(a, sortOption);
                const valB = getValue(b, sortOption);
                return sortDirection === "asc" ? valA - valB : valB - valA;
              })
              .map(t => (
              <View key={t.id} style={[styles.card, t.completed && styles.completedCard]}>
                <View style={styles.row}>
                  <View style={styles.leftCol}>
                    {editingId === t.id ? (
                      <>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                          <Text style={{ width: 50 }}>Date:</Text>
                          <TextInput style={styles.input} placeholder="MM" value={editedFields.mm || ''} onChangeText={(v) => setEditedFields({ ...editedFields, mm: v })} />
                          <TextInput style={styles.input} placeholder="DD" value={editedFields.dd || ''} onChangeText={(v) => setEditedFields({ ...editedFields, dd: v })} />
                          <TextInput style={styles.input} placeholder="YYYY" value={editedFields.yyyy || ''} onChangeText={(v) => setEditedFields({ ...editedFields, yyyy: v })} />
                        </View>

                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                          <Text style={{ width: 50 }}>Time:</Text>
                          <TextInput style={styles.input} placeholder="HH" value={editedFields.hh || ''} onChangeText={(v) => setEditedFields({ ...editedFields, hh: v })} />
                          <Text style={{ marginHorizontal: 3 }}>:</Text>
                          <TextInput style={styles.input} placeholder="MM" value={editedFields.min || ''} onChangeText={(v) => setEditedFields({ ...editedFields, min: v })} />
                          <TouchableOpacity onPress={() => setAmPm(amPm === 'AM' ? 'PM' : 'AM')}>
                            <Text style={{ marginLeft: 10 }}>{amPm}</Text>
                          </TouchableOpacity>
                        </View>

                        <Text>⚡ Energy:</Text>
                        {renderLevelButtons('energy_level', ['Low', 'Medium', 'High'])}

                        <Text>🧠 Mental Load:</Text>
                        {renderLevelButtons('mental_load_level', ['Low', 'Medium', 'High'])}

                        <Text>⏱️ Duration:</Text>
                        {renderLevelButtons('duration_level', ['Short', 'Medium', 'Long'])}

                        <Button title="Done" onPress={() => saveEdit(t.id)} />
                      </>
                    ) : (
                      <>
                        <Text style={styles.task}>{t.task_text}</Text>
                        <Text>📅 Date: {t.due_date ? t.due_date.split(' 00:00:00')[0] : 'Today'}</Text>
                        <Text>
                          ⏰ Time: {formatTime(t.due_time)}
                        </Text>
                        <Text>⚡ Energy: {t.energy_level}</Text>
                        <Text>🧠 Mental: {t.mental_load_level}</Text>
                        <Text>⏱️ Duration: {t.duration_level}</Text>
                        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
                          <TouchableOpacity
                            style={[styles.toggleBtn, t.completed && styles.completedToggle]}
                            onPress={() => toggleCompleted(t.id, t.completed)}
                          >
                            <Text style={styles.toggleText}>
                              {t.completed ? "Mark Incomplete" : "Mark Completed"}
                            </Text>
                          </TouchableOpacity>
                          {t.recurrence && (
                            <Text style={{ marginLeft: 10, fontSize: 20, paddingTop: 8 }}>↻</Text>
                          )}
                        </View>
                      </>
                    )}
                  </View>
                  <View style={styles.rightColWrapper}>
                    <TouchableOpacity style={styles.rightColBox}
                      onPress={() => {
                        setEditingId(t.id);

                        const dateObj = t.due_date ? new Date(t.due_date) : new Date();
                        dateObj.setDate(dateObj.getDate() + 1);
                        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
                        const dd = String(dateObj.getDate()).padStart(2, '0');
                        const yyyy = String(dateObj.getFullYear());

                        let hh = '', min = '', ampm = 'AM';
                        if (t.due_time) {
                          const timeStr = t.due_time.trim();

                          if (/^\d{2}:\d{2}$/.test(timeStr)) {
                            let [h24, m] = timeStr.split(':');
                            h24 = parseInt(h24, 10);
                            ampm = h24 >= 12 ? 'PM' : 'AM';
                            hh = String(((h24 + 11) % 12 + 1)).padStart(2, '0');
                            min = m;
                          } else if (timeStr.includes(' ')) {
                            const [timePart, ampmPart] = timeStr.split(' ');
                            const [h, m] = timePart.split(':');
                            hh = h.padStart(2, '0');
                            min = m;
                            ampm = ampmPart.toUpperCase();
                          }
                        }

                        setEditedFields({
                          mm,
                          dd,
                          yyyy,
                          hh,
                          min,
                          energy_level: t.energy_level,
                          mental_load_level: t.mental_load_level,
                          duration_level: t.duration_level
                        });

                        setAmPm(ampm);
                      }}>
                      <Text style={styles.editBtn}>Edit</Text>
                    </TouchableOpacity>
                    <View style={styles.rightColBox}>
                      <Text style={styles.daysNum}>{calculateDaysLeft(t.due_date)}</Text>
                      <Text style={styles.daysLabel}>Days Left</Text>
                    </View>
                    <TouchableOpacity onPress={() => deleteTask(t.id)} style={styles.trashBtn}>
                      <FontAwesome name="trash" size={20} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    ) : (
      <ScrollView contentContainerStyle={styles.scroll}>
        {recurrenceOrder
          .filter(label => groupedRecurring[label])
          .map(label => (
            <View key={label}>
              <Text style={styles.header}>{label.charAt(0).toUpperCase() + label.slice(1)}</Text>
              {groupedRecurring[label].map((t, i) => (
                <View key={i} style={styles.card}>
                  {editingId === t.id ? (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
                        <Text style={{ width: 50 }}>Time:</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="HH"
                          value={editedFields.hh || ''}
                          onChangeText={(v) => setEditedFields({ ...editedFields, hh: v })}
                        />
                        <Text style={{ marginHorizontal: 3 }}>:</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="MM"
                          value={editedFields.min || ''}
                          onChangeText={(v) => setEditedFields({ ...editedFields, min: v })}
                        />
                        <TouchableOpacity onPress={() => setAmPm(amPm === 'AM' ? 'PM' : 'AM')}>
                          <Text style={{ marginLeft: 10 }}>{amPm}</Text>
                        </TouchableOpacity>
                      </View>

                      <Text>⚡ Energy:</Text>
                      {renderLevelButtons('energy_level', ['Low', 'Medium', 'High'])}

                      <Text>🧠 Mental Load:</Text>
                      {renderLevelButtons('mental_load_level', ['Low', 'Medium', 'High'])}

                      <Text>⏱️ Duration:</Text>
                      {renderLevelButtons('duration_level', ['Short', 'Medium', 'Long'])}

                      <Button title="Done" onPress={() => saveEdit(t.id)} />
                    </>
                  ) : (
                    <>
                      <Text style={styles.task}>{t.task_text}</Text>
                      <Text>
                        ⏰ Time: {formatTime(t.due_time)}
                      </Text>
                      <Text>⚡ Energy: {t.energy_level}</Text>
                      <Text>🧠 Mental: {t.mental_load_level}</Text>
                      <Text>⏱️ Duration: {t.duration_level}</Text>

                      <View style={{ flexDirection: 'row', marginTop: 8 }}>
                        <TouchableOpacity
                          style={[styles.toggleBtn, { backgroundColor: '#888', marginRight: 10 }]}
                          onPress={() => {
                            setEditingId(t.id);

                            let hh = '', min = '', ampm = 'AM';
                            if (t.due_time) {
                              const timeStr = t.due_time.trim();

                              const match = timeStr.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)$/i);
                              if (match) {
                                hh = match[1].padStart(2, '0');
                                min = match[2];
                                ampm = match[3].toUpperCase();
                              }
                            }

                            setEditedFields({
                              hh,
                              min,
                              energy_level: t.energy_level,
                              mental_load_level: t.mental_load_level,
                              duration_level: t.duration_level
                            });

                            setAmPm(ampm);
                          }}
                        >
                          <Text style={styles.toggleText}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.toggleBtn, { backgroundColor: 'red' }]}
                          onPress={() => {
                            deleteTask(t.id);
                            setRecurringTasks(prev => prev.filter(x => x.id !== t.id));
                          }}
                        >
                          <Text style={styles.toggleText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </View>
              ))}
            </View>
          ))}
      </ScrollView>
    )}
  </View>
);
}


const styles = StyleSheet.create({
  topBlock: {
    backgroundColor: '#fff', paddingTop: 40, paddingBottom: 15,
    paddingHorizontal: 20, borderBottomWidth: 1, borderColor: '#ccc'
  },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 10, color: '#000' },
  inputBar: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 5,
    padding: 10,
    marginBottom: 10,
    color: '#000'
  },
  scroll: { padding: 20 },
  header: { fontSize: 20, fontWeight: 'bold', marginTop: 20, color: '#000' },
  card: {
    backgroundColor: '#f2f2f2', padding: 10, borderRadius: 5,
    marginTop: 10
  },
  completedCard: { backgroundColor: '#d3d3d3' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  leftCol: { flex: 1, paddingRight: 10 },
  task: { fontWeight: 'bold', fontSize: 16, marginBottom: 5, color: '#000' },
  toggleBtn: {
    backgroundColor: 'green', padding: 8, marginTop: 10,
    borderRadius: 5, alignItems: 'center', alignSelf: 'flex-start'
  },
  completedToggle: { backgroundColor: '#999' },
  toggleText: { color: '#fff', fontWeight: 'bold' },
  rightColWrapper: { alignItems: 'center', justifyContent: 'center' },
  rightColBox: {
    width: 60, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#e0e0e0', borderRadius: 8, paddingVertical: 5, marginBottom: 8
  },
  editBtn: { fontSize: 14, fontWeight: 'bold', color: '#000' },
  daysNum: { fontSize: 20, fontWeight: 'bold', color: '#000' },
  daysLabel: { fontSize: 12, color: '#333' },
  trashBtn: { backgroundColor: 'red', padding: 6, borderRadius: 6, marginTop: 5 },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 5,
    padding: 5, marginRight: 5, color: '#000', width: 50
  }
});
