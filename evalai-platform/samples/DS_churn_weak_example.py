import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier

df = pd.read_csv("churn.csv")
df = pd.get_dummies(df)
X = StandardScaler().fit_transform(df.drop(columns=["churn"]))
y = df["churn"]
X_train, X_test, y_train, y_test = train_test_split(X, y)
m = RandomForestClassifier().fit(X_train, y_train)
print(m.score(X_test, y_test))
