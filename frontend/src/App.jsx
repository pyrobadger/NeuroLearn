import { useState, useEffect, useRef } from "react";
import { 
  Upload, 
  Brain, 
  Zap, 
  Activity, 
  CheckCircle, 
  XCircle
} from "lucide-react";

function App() {
  // --- STATE ---
  const [file, setFile] = useState(null);
  const [flashcards, setFlashcards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [uploadId, setUploadId] = useState(null);
  const [startTime, setStartTime] = useState(null);

  // Ref for hidden file input
  const fileInputRef = useRef(null);
  
  // Track finished cards for Polling logic AND Progress Bar logic
  const completedIdsRef = useRef(new Set());

  // --- LOGIC: Upload ---
  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      handleUpload(selectedFile);
    }
  };

  const handleUpload = async (selectedFile) => {
    if (!selectedFile) return;
    setUploading(true);
    setFlashcards([]);
    setCurrentIndex(0);
    setSessionDone(false);
    
    // Clear history
    completedIdsRef.current.clear();

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const res = await fetch("http://127.0.0.1:8000/upload_pdf", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!data.upload_id) {
        alert("Error starting upload.");
        setUploading(false);
        return;
      }

      setUploadId(data.upload_id);
      setUploading(false);
    } catch (err) {
      console.error("Upload error:", err);
      setUploading(false);
    }
  };

  // --- LOGIC: Timer ---
  useEffect(() => {
    if (flashcards.length > 0 && !showAnswer) {
      setStartTime(Date.now());
    }
  }, [currentIndex, flashcards, showAnswer]);

  // --- LOGIC: Review ---
  const handleReview = async (correct) => {
    const card = flashcards[currentIndex];
    if (!card) return;

    const endTime = Date.now();
    const timeTaken = Math.max(0.1, (endTime - startTime) / 1000);

    console.log(`Card ${card.id}: Time taken ${timeTaken}s`);

    await fetch("http://127.0.0.1:8000/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        card_id: card.id,
        correct,
        response_time: timeTaken,
      }),
    });

    let updatedDeck = [...flashcards];
    if (correct) {
      // Mark as done
      completedIdsRef.current.add(card.id);
      updatedDeck.splice(currentIndex, 1);
    } else {
      // Re-queue
      const missedCard = updatedDeck[currentIndex];
      updatedDeck.splice(currentIndex, 1);
      updatedDeck.push(missedCard);
    }

    setFlashcards(updatedDeck);
    setShowAnswer(false);

    if (updatedDeck.length === 0) {
      setSessionDone(true);
    } else if (currentIndex >= updatedDeck.length) {
      setCurrentIndex(0);
    }
  };

  // --- LOGIC: Polling ---
  useEffect(() => {
    if (!uploadId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:8000/next_cards/${uploadId}`);
        if (res.ok) {
          const newCards = await res.json();
          setFlashcards((prev) => {
            const existingIds = new Set(prev.map((c) => c.id));
            // Only add if unique AND not already completed
            const uniqueNew = newCards.filter((c) => 
              !existingIds.has(c.id) && !completedIdsRef.current.has(c.id)
            );
            return [...prev, ...uniqueNew];
          });
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [uploadId]);

  // ============================================================
  // VIEW 1: LANDING PAGE
  // ============================================================
  if (!uploading && !uploadId && !sessionDone) {
    return (
      <div className="relative min-h-screen bg-black text-white overflow-hidden font-sans selection:bg-white/20">
        <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-white/5 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-20%] left-[-10%] w-[600px] h-[600px] bg-blue-900/10 rounded-full blur-[100px] pointer-events-none" />

        <nav className="relative z-10 flex items-center justify-center pt-6">
          <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-full px-8 py-3 flex items-center gap-8 shadow-2xl">
            <div className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-white" />
              <span className="font-bold tracking-wide">NeuroLearn</span>
            </div>
          </div>
        </nav>

        <main className="relative z-10 flex flex-col items-center justify-center mt-20 md:mt-32 px-4 text-center">
          <div className="inline-flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-4 py-1.5 mb-8 backdrop-blur-sm animate-fade-in-up">
            <Zap className="w-3 h-3 text-yellow-200" />
            <span className="text-xs text-gray-300 tracking-wide">Unlock Your Mind's Spark</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-b from-white via-white to-gray-500 bg-clip-text text-transparent drop-shadow-2xl">
            Don't just read. <br /> Retain
          </h1>

          <p className="text-gray-400 text-lg max-w-2xl mb-10 leading-relaxed">
            Secure your knowledge assets with AI-driven 
            <span className="text-white"> active recall</span> 
          </p>

          <div className="flex flex-col md:flex-row gap-4 items-center">
            <input 
              type="file" 
              accept="application/pdf" 
              ref={fileInputRef} 
              onChange={handleFileChange} 
              className="hidden" 
            />
            
            <button 
              onClick={() => fileInputRef.current.click()}
              className="group bg-white text-black px-8 py-3.5 rounded-full font-semibold hover:bg-gray-200 transition-all flex items-center gap-2 shadow-[0_0_20px_rgba(255,255,255,0.3)]"
            >
              <Upload className="w-4 h-4" />
              Upload PDF to Start
            </button>
          </div>

          <div className="absolute top-1/2 w-full h-full pointer-events-none hidden md:block">
            <div className="absolute top-[-50px] left-[10%] flex items-center gap-3 opacity-60">
              <div className="w-2 h-2 bg-white rounded-full shadow-[0_0_10px_white]" />
              <div className="h-[1px] w-16 bg-gradient-to-r from-white to-transparent" />
              <div className="text-xs text-gray-400 text-left">
                <div className="text-white font-bold">Cortex</div>
                <div>20.945</div>
              </div>
            </div>
             <div className="absolute top-[20px] right-[15%] flex items-center flex-row-reverse gap-3 opacity-60">
              <div className="w-2 h-2 bg-white rounded-full shadow-[0_0_10px_white]" />
              <div className="h-[1px] w-16 bg-gradient-to-l from-white to-transparent" />
              <div className="text-xs text-gray-400 text-right">
                <div className="text-white font-bold">Recall</div>
                <div>98.4%</div>
              </div>
            </div>
            <div className="absolute bottom-[20%] left-[15%] flex items-center gap-3 opacity-40">
              <div className="p-2 border border-white/10 rounded-full bg-black/50">
                 <Activity className="w-4 h-4 text-white" />
              </div>
              <div className="h-[1px] w-24 bg-white/20" />
              <div className="text-xs text-gray-500">
                <div className="text-white">Sync</div>
                <div>Active</div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ============================================================
  // VIEW 2: LOADING SCREEN
  // ============================================================
  // ✅ FIX 1: Ensure we don't show loading if the session is marked done
  const isWaitingForCards = uploadId && flashcards.length === 0 && !sessionDone;
  
  if (uploading || isWaitingForCards) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white relative overflow-hidden">
         <div className="absolute w-[500px] h-[500px] bg-white/5 rounded-full blur-[100px] animate-pulse" />
         <div className="z-10 flex flex-col items-center gap-6">
            <div className="w-16 h-16 border-t-2 border-white rounded-full animate-spin" />
            <h2 className="text-2xl font-light tracking-widest uppercase">Analyzing Cortex...</h2>
            <p className="text-gray-500 text-sm">AI is extracting knowledge from your PDF</p>
         </div>
      </div>
    );
  }

  // ============================================================
  // VIEW 3: SESSION COMPLETE
  // ============================================================
  if (sessionDone) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center text-white relative">
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20"></div>
        <div className="z-10 text-center">
            <CheckCircle className="w-20 h-20 text-green-500 mx-auto mb-6 drop-shadow-[0_0_15px_rgba(34,197,94,0.5)]" />
            <h2 className="text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-500">System Synced</h2>
            <p className="text-gray-400 mb-8">Neural pathways updated successfully.</p>
            <button
            onClick={() => {
                setFile(null);
                setFlashcards([]);
                setSessionDone(false);
                setUploadId(null);
                completedIdsRef.current.clear();
            }}
            className="bg-white text-black px-8 py-3 rounded-full hover:scale-105 transition font-semibold"
            >
            Upload Another Data Stream
            </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // VIEW 4: STUDY INTERFACE
  // ============================================================
  if (flashcards.length > 0) {
    const rawCard = flashcards[currentIndex];
    if (!rawCard) return <div className="bg-black text-white h-screen flex items-center justify-center">Loading stream...</div>;

    const card = {
      question: String(rawCard.question || "").trim(),
      answer: String(rawCard.answer || "").trim(),
      id: rawCard.id,
      prob: rawCard.recall_prob !== undefined ? rawCard.recall_prob : 0.5 
    };

    // ✅ FIX 2: Progress Bar Calculation
    const completedCount = completedIdsRef.current.size;
    const totalCardsSeen = completedCount + flashcards.length;
    // Prevent divide by zero, default to 0%
    const progressPercentage = totalCardsSeen > 0 
        ? (completedCount / totalCardsSeen) * 100 
        : 0;

    // ✅ FIX 3: Better Retention Score Logic
    let probColor = "text-gray-400 border-gray-600";
    let probText = "UNRATED";
    
    if (card.prob === 0.5) {
        // New card default
        probColor = "text-blue-400 border-blue-500 shadow-[0_0_10px_rgba(96,165,250,0.3)]";
        probText = "NEW DATA";
    } else if (card.prob > 0.7) {
        probColor = "text-green-400 border-green-500 shadow-[0_0_10px_rgba(74,222,128,0.3)]";
        probText = `RETENTION: ${(card.prob * 100).toFixed(0)}%`;
    } else if (card.prob < 0.4) {
        probColor = "text-red-400 border-red-500 shadow-[0_0_10px_rgba(248,113,113,0.3)]";
        probText = `RETENTION: ${(card.prob * 100).toFixed(0)}%`;
    } else {
        probColor = "text-yellow-400 border-yellow-500 shadow-[0_0_10px_rgba(250,204,21,0.3)]";
        probText = `RETENTION: ${(card.prob * 100).toFixed(0)}%`;
    }

    return (
      <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center p-6 font-sans relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-50" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[400px] h-[400px] bg-blue-900/20 rounded-full blur-[100px] pointer-events-none" />

        <header className="w-full max-w-3xl flex justify-between items-center mb-12 z-10">
             <div className="flex items-center gap-2 opacity-80">
                <Brain className="w-5 h-5" />
                <span className="font-bold tracking-wide">NeuroLearn</span>
             </div>
             <div className="text-xs text-gray-500 border border-white/10 px-3 py-1 rounded-full">
                Session ID: {uploadId?.slice(0,8)}
             </div>
        </header>

        <div className="w-full max-w-2xl relative z-10">
          {/* Progress Bar: Using calculated percentage */}
          <div className="w-full bg-white/5 h-1 rounded-full mb-6 overflow-hidden">
             <div 
                className="h-full bg-white/80 transition-all duration-500 ease-out" 
                style={{ width: `${progressPercentage}%` }} 
             />
          </div>

          <div className="bg-white/5 backdrop-blur-xl border border-white/10 p-10 rounded-3xl shadow-2xl min-h-[400px] flex flex-col justify-between">
            
            <div className="flex justify-between items-start mb-8">
                <span className="text-xs uppercase tracking-widest text-gray-500">
                   Node {currentIndex + 1}
                </span>
                <div className={`flex items-center gap-2 border px-3 py-1 rounded-full text-xs font-mono transition-all duration-500 ${probColor} bg-black/40`}>
                    <Activity className="w-3 h-3" />
                    <span>{probText}</span>
                </div>
            </div>

            <div className="flex-grow flex items-center justify-center text-center">
                {!showAnswer ? (
                    <h2 className="text-2xl md:text-3xl font-medium leading-snug animate-fade-in">
                        {card.question}
                    </h2>
                ) : (
                    <div className="animate-fade-in-up w-full">
                        <div className="mb-2 text-xs text-gray-500 uppercase tracking-widest">Analysis</div>
                        <p className="text-xl md:text-2xl text-gray-200 font-light leading-relaxed">
                            {card.answer}
                        </p>
                    </div>
                )}
            </div>

            <div className="mt-10 pt-6 border-t border-white/5">
                {!showAnswer ? (
                    <button 
                        onClick={() => setShowAnswer(true)}
                        className="w-full bg-white text-black font-bold py-4 rounded-xl hover:bg-gray-200 hover:scale-[1.02] transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)]"
                    >
                        Reveal Data
                    </button>
                ) : (
                    <div className="flex gap-4">
                        <button 
                            onClick={() => handleReview(false)}
                            className="flex-1 bg-red-500/10 border border-red-500/50 text-red-400 py-4 rounded-xl hover:bg-red-500/20 transition flex items-center justify-center gap-2"
                        >
                            <XCircle className="w-5 h-5" /> Missed
                        </button>
                        <button 
                            onClick={() => handleReview(true)}
                            className="flex-1 bg-green-500/10 border border-green-500/50 text-green-400 py-4 rounded-xl hover:bg-green-500/20 transition flex items-center justify-center gap-2"
                        >
                            <CheckCircle className="w-5 h-5" /> Recalled
                        </button>
                    </div>
                )}
            </div>

          </div>
        </div>
        
        <div className="mt-8 flex items-center gap-2 text-xs text-gray-600">
            <Zap className="w-3 h-3" />
            <span>AI latency tracking enabled</span>
        </div>

      </div>
    );
  }

  return null;
}

export default App;