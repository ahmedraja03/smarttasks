import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.multioutput import MultiOutputClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import Pipeline
import joblib


df = pd.read_csv("task_dataset.csv")


X = df['task']
y = df[['energy_level', 'duration_level', 'mental_load_level']]


pipeline = Pipeline([
    ('tfidf', TfidfVectorizer()),
    ('clf', MultiOutputClassifier(RandomForestClassifier()))
])


pipeline.fit(X, y)


joblib.dump(pipeline, 'model.pkl')

print("Model trained and saved as model.pkl")
