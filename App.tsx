
import React, { useState, useRef, useCallback } from 'react';
import { generateSpeech, transcribeAudio } from './services/geminiService';
import { decode, decodeAudioData, createWavBlob } from './utils/audioUtils';
import { UploadIcon, MicIcon, StopCircleIcon, PlayIcon, LoaderIcon, AlertTriangleIcon, DownloadIcon, DocumentTextIcon } from './components/Icons';

type Tab = 'upload' | 'record';

const PREBUILT_VOICES = [
  { id: 'Kore', name: 'Kore (Female)' },
  { id: 'Puck', name: 'Puck (Male)' },
  { id: 'Charon', name: 'Charon (Male)' },
  { id: 'Fenrir', name: 'Fenrir (Male)' },
  { id: 'Zephyr', name: 'Zephyr (Female)' },
];

// Helper components are defined outside the main App component to prevent re-creation on re-renders.

interface AudioUploaderProps {
  onAudioUpload: (file: File) => void;
  disabled: boolean;
}

const AudioUploader: React.FC<AudioUploaderProps> = ({ onAudioUpload, disabled }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onAudioUpload(file);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
  };

  const handleDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onAudioUpload(file);
    }
  };

  return (
    <div className="mt-4">
      <label
        htmlFor="audio-upload"
        className={`flex flex-col items-center justify-center w-full h-32 px-4 transition bg-slate-800 border-2 border-slate-600 border-dashed rounded-md appearance-none ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-indigo-400'}`}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <span className="flex items-center space-x-2">
          <UploadIcon className="w-6 h-6 text-slate-400" />
          <span className="font-medium text-slate-400">
            Drop files to attach, or <span className="text-indigo-400 underline">browse</span>
          </span>
        </span>
      </label>
      <input
        id="audio-upload"
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleFileChange}
        disabled={disabled}
      />
    </div>
  );
};

interface AudioRecorderProps {
  isRecording: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  disabled: boolean;
}

const AudioRecorder: React.FC<AudioRecorderProps> = ({ isRecording, onStartRecording, onStopRecording, disabled }) => {
  return (
    <div className="mt-4 flex flex-col items-center justify-center w-full h-32 bg-slate-800 border-2 border-slate-700 rounded-md">
      <button
        onClick={isRecording ? onStopRecording : onStartRecording}
        disabled={disabled && !isRecording}
        className={`flex items-center justify-center w-16 h-16 rounded-full transition-colors duration-300 ${isRecording ? 'bg-red-500 hover:bg-red-600' : 'bg-indigo-500 hover:bg-indigo-600'} disabled:bg-slate-600 disabled:cursor-not-allowed`}
        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
      >
        {isRecording ? (
          <StopCircleIcon className="w-8 h-8 text-white" />
        ) : (
          <MicIcon className="w-8 h-8 text-white" />
        )}
      </button>
      <p className="mt-2 text-sm text-slate-400">
        {isRecording ? 'Recording...' : 'Click to record'}
      </p>
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('upload');
  const [sourceAudioUrl, setSourceAudioUrl] = useState<string | null>(null);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [generatedAudio, setGeneratedAudio] = useState<string | null>(null);
  const [text, setText] = useState<string>('');
  const [selectedVoice, setSelectedVoice] = useState<string>('Kore');
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);

  const handleAudioUpload = (file: File) => {
    setSourceAudioUrl(URL.createObjectURL(file));
    setRecordedAudioBlob(null); // Clear recorded blob on new upload
    setError(null);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setIsRecording(true);
      setError(null);
      setSourceAudioUrl(null);
      setRecordedAudioBlob(null);
      mediaRecorderRef.current = new MediaRecorder(stream);
      mediaRecorderRef.current.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };
      mediaRecorderRef.current.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioUrl = URL.createObjectURL(audioBlob);
        setSourceAudioUrl(audioUrl);
        setRecordedAudioBlob(audioBlob);
        audioChunksRef.current = [];
        stream.getTracks().forEach(track => track.stop());
      };
      mediaRecorderRef.current.start();
    } catch (err) {
      console.error("Error accessing microphone:", err);
      setError("Could not access microphone. Please check your browser permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleGenerateSpeech = useCallback(async () => {
    if (!text.trim() || !sourceAudioUrl) {
      setError("Please provide a voice sample and enter some text to generate speech.");
      return;
    }
    setIsLoading(true);
    setError(null);
    setGeneratedAudio(null);
    try {
      const audioData = await generateSpeech(text, selectedVoice);
      setGeneratedAudio(audioData);
    } catch (err) {
      console.error("Error generating speech:", err);
      setError("Failed to generate speech. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  }, [text, sourceAudioUrl, selectedVoice]);
  
  const handleTranscribe = async () => {
    if (!recordedAudioBlob) {
        setError("No recorded audio available to transcribe.");
        return;
    }
    setIsTranscribing(true);
    setError(null);
    try {
        const transcription = await transcribeAudio(recordedAudioBlob);
        setText(transcription);
    } catch (err) {
        console.error("Error transcribing audio:", err);
        setError("Failed to transcribe audio. Please try again.");
    } finally {
        setIsTranscribing(false);
    }
  };

  const playGeneratedAudio = async () => {
    if (!generatedAudio) return;
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      const audioContext = audioContextRef.current;
      const decodedData = decode(generatedAudio);
      const audioBuffer = await decodeAudioData(decodedData, audioContext, 24000, 1);
      
      // Ensure context is running
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.start();
    } catch (err) {
      console.error("Error playing audio:", err);
      setError("Could not play the generated audio.");
    }
  };
  
  const handleDownload = () => {
    if (!generatedAudio) return;
    try {
        const pcmData = decode(generatedAudio);
        const wavBlob = createWavBlob(pcmData, 24000, 1);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = 'generated_speech.wav';
        document.body.appendChild(a);
        a.click();
        URL.revokeObjectURL(url);
        a.remove();
    } catch (err) {
        console.error("Error creating download link:", err);
        setError("Could not prepare the audio for download.");
    }
  };


  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-900 text-white font-sans">
      <div className="w-full max-w-2xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Voice Generator
          </h1>
          <p className="mt-2 text-lg text-slate-400">
            Provide a voice sample, type your text, and hear it spoken.
          </p>
        </header>

        <div className="bg-slate-800/50 backdrop-blur-sm p-8 rounded-2xl shadow-2xl border border-slate-700 space-y-8">
          {/* Step 1: Voice Sample */}
          <div>
            <h2 className="text-xl font-semibold text-white">1. Provide a Voice Sample</h2>
            <div className="border-b border-slate-600 mt-2">
              <nav className="-mb-px flex space-x-6" aria-label="Tabs">
                <button onClick={() => setActiveTab('upload')} className={`${activeTab === 'upload' ? 'border-indigo-400 text-indigo-400' : 'border-transparent text-slate-400 hover:text-slate-300 hover:border-slate-500'} whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors`}>
                  Upload File
                </button>
                <button onClick={() => setActiveTab('record')} className={`${activeTab === 'record' ? 'border-indigo-400 text-indigo-400' : 'border-transparent text-slate-400 hover:text-slate-300 hover:border-slate-500'} whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors`}>
                  Record Audio
                </button>
              </nav>
            </div>
            {activeTab === 'upload' ? (
              <AudioUploader onAudioUpload={handleAudioUpload} disabled={isRecording} />
            ) : (
              <AudioRecorder isRecording={isRecording} onStartRecording={startRecording} onStopRecording={stopRecording} disabled={isLoading || isTranscribing}/>
            )}
             <div className="mt-2 text-xs text-center text-slate-500">
                Note: This demo uses a pre-built voice for generation. Custom voice cloning from your sample is an advanced feature.
             </div>
            {sourceAudioUrl && (
              <div className="mt-4 p-3 bg-slate-700/50 rounded-lg">
                <p className="text-sm font-medium text-slate-300 mb-2">Voice Sample Preview:</p>
                <audio controls src={sourceAudioUrl} className="w-full h-10"></audio>
                {recordedAudioBlob && (
                  <div className="mt-3 text-center">
                    <button
                      onClick={handleTranscribe}
                      disabled={isTranscribing}
                      className="w-full sm:w-auto px-6 py-2 bg-teal-600 text-white font-semibold rounded-md hover:bg-teal-700 disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors flex items-center justify-center mx-auto"
                    >
                      {isTranscribing ? (
                        <>
                          <LoaderIcon className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" />
                          Transcribing...
                        </>
                      ) : (
                        <>
                          <DocumentTextIcon className="-ml-1 mr-2 h-5 w-5" />
                          Transcribe to Text
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          
          {/* Step 2: Text Input */}
          <div>
            <h2 className="text-xl font-semibold text-white">2. Enter Text to Synthesize</h2>
            <div className="mt-4">
              <label htmlFor="voice-select" className="block text-sm font-medium text-slate-300">
                Choose a Voice
              </label>
              <select
                id="voice-select"
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base bg-slate-800 border border-slate-600 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md text-white"
                disabled={isLoading}
              >
                {PREBUILT_VOICES.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type anything you want the voice to say, or transcribe your recording..."
              className="mt-4 w-full h-28 p-3 bg-slate-800 border border-slate-600 rounded-md focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition text-slate-300 placeholder-slate-500"
              disabled={isLoading}
            />
          </div>

          {/* Step 3: Generate */}
          <div className="text-center">
            <button
              onClick={handleGenerateSpeech}
              disabled={isLoading || !sourceAudioUrl || !text}
              className="w-full sm:w-auto px-8 py-3 bg-indigo-600 text-white font-semibold rounded-md hover:bg-indigo-700 disabled:bg-slate-600 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105 flex items-center justify-center mx-auto"
            >
              {isLoading ? (
                <>
                  <LoaderIcon className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" />
                  Generating...
                </>
              ) : "Generate Speech"}
            </button>
          </div>
          
          {error && (
            <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-md flex items-center space-x-3">
              <AlertTriangleIcon className="w-5 h-5"/>
              <span>{error}</span>
            </div>
          )}

          {generatedAudio && !isLoading && (
            <div className="p-4 bg-slate-700/50 rounded-lg animate-fade-in">
              <h3 className="text-lg font-semibold text-white mb-3 text-center">Generated Speech</h3>
              <div className="flex items-center justify-center p-4 gap-4">
                 <button 
                  onClick={playGeneratedAudio}
                  className="flex items-center justify-center w-20 h-20 rounded-full bg-green-500 hover:bg-green-600 transition-colors transform hover:scale-110"
                  aria-label="Play generated audio"
                >
                  <PlayIcon className="w-10 h-10 text-white" />
                </button>
                 <button 
                  onClick={handleDownload}
                  className="flex items-center justify-center w-20 h-20 rounded-full bg-sky-500 hover:bg-sky-600 transition-colors transform hover:scale-110"
                  aria-label="Download generated audio"
                >
                  <DownloadIcon className="w-10 h-10 text-white" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}