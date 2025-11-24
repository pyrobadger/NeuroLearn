import torch
import torch.nn as nn
import torch.optim as optim
import numpy as np

# 1. Define the Neural Network Architecture (Must match main.py)
class RecallANN(nn.Module):
    def __init__(self):
        super().__init__()
        # Inputs: [Response Time, Correct(0/1), Difficulty(0.5-2.0), Review Count]
        self.fc1 = nn.Linear(4, 16)
        self.fc2 = nn.Linear(16, 8)
        self.fc3 = nn.Linear(8, 1)

    def forward(self, x):
        x = torch.relu(self.fc1(x))
        x = torch.relu(self.fc2(x))
        return torch.sigmoid(self.fc3(x))

# 2. Generate Synthetic Training Data
def generate_dummy_data(n=5000):
    data = []
    targets = []
    
    print(f"Generating {n} synthetic study logs...")
    
    for _ in range(n):
        # -- Simulate Inputs --
        # Time: Random between 0.5s and 20s
        response_time = np.random.uniform(0.5, 20.0) 
        # Correct: 70% chance of being correct
        is_correct = np.random.choice([0, 1], p=[0.3, 0.7])
        # Difficulty: Easy(0.5), Medium(1.0), Hard(2.0)
        difficulty = np.random.choice([0.5, 1.0, 2.0])
        # Review Count: 1 to 10 times seen previously
        review_count = np.random.randint(1, 15)

        # -- Simulate "Real" Recall Probability (The Logic) --
        # Base score
        score = 0.5
        
        if is_correct:
            score += 0.3
            # Bonus for speed
            if response_time < 3.0: score += 0.2
            elif response_time < 7.0: score += 0.1
            # Penalty for slowness despite being correct
            elif response_time > 15.0: score -= 0.1
        else:
            # Wrong is a heavy penalty
            score = 0.1

        # Adjust for difficulty (Harder cards need more proof of mastery)
        score -= (difficulty * 0.05)
        
        # Adjust for history (More reviews = stronger memory)
        score += (review_count * 0.02)

        # Clamp result between 0 and 1
        score = max(0.0, min(1.0, score))
        
        data.append([response_time, is_correct, difficulty, review_count])
        targets.append([score])

    return torch.tensor(data, dtype=torch.float32), torch.tensor(targets, dtype=torch.float32)

# 3. Train the Model
if __name__ == "__main__":
    model = RecallANN()
    optimizer = optim.Adam(model.parameters(), lr=0.01)
    criterion = nn.MSELoss()

    X_train, y_train = generate_dummy_data()

    print("Training Neural Network...")
    epochs = 500
    for epoch in range(epochs):
        optimizer.zero_grad()
        outputs = model(X_train)
        loss = criterion(outputs, y_train)
        loss.backward()
        optimizer.step()
        
        if epoch % 100 == 0:
            print(f"Epoch {epoch}: Loss = {loss.item():.4f}")

    # 4. Save the "Brain"
    torch.save(model.state_dict(), "neuro_brain.pth")
    print("\n✅ Success! Model saved to 'neuro_brain.pth'.")
    print("You can now run main.py")