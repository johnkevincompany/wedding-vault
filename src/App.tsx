import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  serverTimestamp,
  Timestamp 
} from 'firebase/firestore';
import { 
  getStorage, 
  ref, 
  uploadBytesResumable, 
  getDownloadURL, 
  deleteObject 
} from 'firebase/storage';
import { 
  Folder, 
  FileText, 
  Trash2, 
  Plus, 
  Save, 
  HardDrive, 
  Search, 
  X,
  Loader2,
  File as FileIcon,
  Image as ImageIcon,
  Lock,
  Moon,
  Sun,
  Download,
  ShieldCheck,
  Smartphone,
  Wifi,
  Key,
  Video,
  Play
} from 'lucide-react';

// --- Firebase Initialization ---
// PASTE YOUR KEYS FROM STEP 1 HERE
const firebaseConfig = {
  apiKey: "AIzaSyBWABAkrl-MZB_AbV9A8744hCesBN9bZ-I",
  authDomain: "weddingvault-6b4ec.firebaseapp.com",
  projectId: "weddingvault-6b4ec",
  storageBucket: "weddingvault-6b4ec.firebasestorage.app",
  messagingSenderId: "829680475008",
  appId: "1:829680475008:web:09405ed3fc791327b27f65"
};


// Initialize Firebase with those keys
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
// @ts-ignore
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- Types ---
interface StoredFile {
  id: string;
  name: string;
  type: 'text' | 'image' | 'video' | 'secret';
  content: string; // text content or URL to storage
  storagePath?: string; // Path in Firebase Storage (for deletion)
  createdAt: Timestamp | null;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  
  const [viewFile, setViewFile] = useState<StoredFile | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [darkMode, setDarkMode] = useState(false);
  
  // Form State
  const [fileName, setFileName] = useState('');
  const [fileContent, setFileContent] = useState(''); // Text or URL
  const [fileType, setFileType] = useState<'text' | 'secret' | 'image' | 'video'>('text');
  
  // Upload State
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // 1. Auth Initialization
  useEffect(() => {
    const initAuth = async () => {
      try {
        // @ts-ignore
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          // @ts-ignore
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth failed", error);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. Data Fetching
  useEffect(() => {
    if (!user) return;

    const filesCollection = collection(db, 'artifacts', appId, 'users', user.uid, 'files');

    const unsubscribe = onSnapshot(filesCollection, (snapshot) => {
      const loadedFiles: StoredFile[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as StoredFile));
      
      loadedFiles.sort((a, b) => {
        const tA = a.createdAt?.toMillis() || 0;
        const tB = b.createdAt?.toMillis() || 0;
        return tB - tA;
      });

      setFiles(loadedFiles);
      setLoading(false);
    }, (error) => {
      console.error("Firestore error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // --- Handlers ---

  const handleSave = async () => {
    if (!user || !fileName.trim()) return;
    
    // If we have a pending file upload (Image/Video)
    if (pendingFile && (fileType === 'image' || fileType === 'video')) {
      await uploadFileAndSave(pendingFile);
    } else {
      // Just text/secret
      await saveToFirestore(fileContent, undefined);
    }
  };

  const uploadFileAndSave = async (file: File) => {
    if (!user) return;
    setIsUploading(true);
    
    try {
      // Create a reference to 'images/userId/filename'
      const storagePath = `artifacts/${appId}/users/${user.uid}/${Date.now()}_${file.name}`;
      const storageRef = ref(storage, storagePath);
      
      const uploadTask = uploadBytesResumable(storageRef, file);

      uploadTask.on('state_changed', 
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploadProgress(progress);
        }, 
        (error) => {
          console.error("Upload failed", error);
          alert("Upload failed. Did you enable Storage in Firebase Console?");
          setIsUploading(false);
        }, 
        async () => {
          // Upload completed successfully, now get the download URL
          const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          await saveToFirestore(downloadURL, storagePath);
          setIsUploading(false);
          setUploadProgress(0);
          setPendingFile(null);
        }
      );
    } catch (error) {
      console.error("Error starting upload:", error);
      setIsUploading(false);
    }
  };

  const saveToFirestore = async (content: string, storagePath?: string) => {
    if (!user) return;
    try {
      const filesCollection = collection(db, 'artifacts', appId, 'users', user.uid, 'files');
      await addDoc(filesCollection, {
        name: fileName,
        content: content,
        type: fileType,
        storagePath: storagePath || null,
        createdAt: serverTimestamp()
      });
      closeModal();
    } catch (error) {
      console.error("Error adding file doc:", error);
    }
  };

  const handleDelete = async (e: React.MouseEvent, file: StoredFile) => {
    e.stopPropagation();
    if (!user || !confirm('Are you sure you want to delete this file?')) return;

    try {
      // 1. Delete from Storage if it has a path
      if (file.storagePath) {
        const fileRef = ref(storage, file.storagePath);
        await deleteObject(fileRef).catch(err => console.log("Storage delete error (might already be gone):", err));
      }

      // 2. Delete from Firestore
      const fileDoc = doc(db, 'artifacts', appId, 'users', user.uid, 'files', file.id);
      await deleteDoc(fileDoc);
      
      if (viewFile?.id === file.id) setViewFile(null);
    } catch (error) {
      console.error("Error deleting file:", error);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'image' | 'video') => {
    const file = e.target.files?.[0];
    if (file) {
      setFileType(type);
      setPendingFile(file);
      
      // Create local preview
      const objectUrl = URL.createObjectURL(file);
      setFileContent(objectUrl);
      
      if (!fileName) setFileName(file.name);
    }
  };

  // --- Other Helpers ---
  const handleExport = () => {
    const dataStr = JSON.stringify(files, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = 'my_cloud_vault_backup.json';
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const openCreateModal = () => {
    setFileName('');
    setFileContent('');
    setFileType('text');
    setPendingFile(null);
    setUploadProgress(0);
    setViewFile(null);
    setIsModalOpen(true);
  };

  const openViewModal = (file: StoredFile) => {
    setViewFile(file);
    setFileName(file.name);
    setFileContent(file.content);
    setFileType(file.type);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    // Revoke preview URL if it exists and was temporary
    if (pendingFile && fileContent.startsWith('blob:')) {
      URL.revokeObjectURL(fileContent);
    }
    setIsModalOpen(false);
    setViewFile(null);
    setPendingFile(null);
    setUploadProgress(0);
  };

  // --- Filtered Files & Stats ---
  const filteredFiles = useMemo(() => {
    return files.filter(f => f.name.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [files, searchTerm]);

  const storageUsed = useMemo(() => {
    // This is now just a rough estimate of metadata size + simulated file sizes
    // We can't know true storage bucket usage easily from client
    const count = files.length;
    // Assume avg photo/video is larger now
    const estimatedSize = files.reduce((acc, curr) => {
       if (curr.type === 'video') return acc + 5000 * 1024; // Assume 5MB
       if (curr.type === 'image') return acc + 500 * 1024;  // Assume 500KB
       return acc + (curr.content?.length || 0);
    }, 0);
    return (estimatedSize / (1024 * 1024)).toFixed(2); // In MB
  }, [files]);

  // --- Theme Classes ---
  const bgMain = darkMode ? 'bg-slate-900' : 'bg-slate-100';
  const bgSidebar = darkMode ? 'bg-slate-800' : 'bg-white';
  const textMain = darkMode ? 'text-slate-100' : 'text-slate-900';
  const textMuted = darkMode ? 'text-slate-400' : 'text-slate-500';
  const borderCol = darkMode ? 'border-slate-700' : 'border-slate-200';
  const cardBg = darkMode ? 'bg-slate-800' : 'bg-white';
  const inputBg = darkMode ? 'bg-slate-700' : 'bg-slate-100';

  if (loading) {
    return (
      <div className={`flex h-screen w-full items-center justify-center ${bgMain} ${textMuted}`}>
        <Loader2 className="animate-spin mr-2" /> Initializing Vault...
      </div>
    );
  }

  return (
    <div className={`flex h-screen w-full font-sans overflow-hidden transition-colors duration-200 ${bgMain} ${textMain}`}>
      
      {/* Sidebar */}
      <aside className={`w-64 ${bgSidebar} border-r ${borderCol} flex-col hidden md:flex transition-colors duration-200`}>
        <div className={`p-6 flex items-center space-x-2 border-b ${borderCol}`}>
          <div className="bg-indigo-600 p-2 rounded-lg">
            <HardDrive className="text-white w-5 h-5" />
          </div>
          <span className={`font-bold text-lg ${textMain}`}>CloudVault</span>
        </div>
        
        <nav className="flex-1 p-4 space-y-1">
          <button className="w-full flex items-center space-x-3 px-4 py-3 bg-indigo-500/10 text-indigo-500 rounded-lg font-medium">
            <Folder className="w-5 h-5" />
            <span>My Files</span>
          </button>
          
          <button className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg font-medium transition-colors ${darkMode ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-100 text-slate-600'}`}>
            <ImageIcon className="w-5 h-5" />
            <span>Photos & Videos</span>
          </button>

          <div className={`mt-6 px-4 py-2 ${textMuted} text-xs font-semibold uppercase tracking-wider`}>
            System
          </div>

          <button 
            onClick={() => setIsConnectModalOpen(true)}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg font-medium transition-colors ${darkMode ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-100 text-slate-600'}`}
          >
            <Smartphone className="w-5 h-5" />
            <span>Connect App</span>
          </button>

          <button 
            onClick={() => setDarkMode(!darkMode)}
            className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg font-medium transition-colors ${darkMode ? 'hover:bg-slate-700 text-slate-300' : 'hover:bg-slate-100 text-slate-600'}`}
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </nav>

        <div className={`p-6 ${darkMode ? 'bg-slate-900/50' : 'bg-slate-50'} border-t ${borderCol}`}>
          <div className="flex justify-between items-center mb-2">
            <span className={`text-xs font-semibold ${textMuted} uppercase`}>Est. Usage</span>
            <span className="text-xs font-bold text-indigo-500">{storageUsed} MB</span>
          </div>
          <div className={`w-full rounded-full h-2 ${darkMode ? 'bg-slate-700' : 'bg-slate-200'}`}>
            {/* 5GB = 5120MB */}
            <div className="bg-indigo-500 h-2 rounded-full" style={{ width: `${Math.min((parseFloat(storageUsed) / 5120) * 100, 100)}%` }}></div>
          </div>
          <div className="flex items-center space-x-2 mt-3 text-emerald-500 text-xs font-medium">
            <ShieldCheck className="w-4 h-4" />
            <span>5GB Free Storage</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full relative">
        {/* Header */}
        <header className={`h-16 ${bgSidebar} border-b ${borderCol} flex items-center justify-between px-6 transition-colors duration-200`}>
          <div className="flex items-center flex-1 max-w-xl">
            <div className="relative w-full">
              <Search className={`absolute left-3 top-1/2 transform -translate-y-1/2 ${textMuted} w-4 h-4`} />
              <input 
                type="text" 
                placeholder="Search your files..." 
                className={`w-full pl-10 pr-4 py-2 ${inputBg} border-none rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm ${textMain}`}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="ml-4 flex items-center space-x-4">
            <button 
              onClick={openCreateModal}
              className="hidden sm:flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm font-medium text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Upload</span>
            </button>
             <button 
              onClick={openCreateModal}
              className="sm:hidden flex items-center justify-center bg-indigo-600 text-white w-10 h-10 rounded-full shadow-lg"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {!user ? (
            <div className={`flex flex-col items-center justify-center h-full ${textMuted}`}>
              <p>Connecting to secure storage...</p>
            </div>
          ) : files.length === 0 ? (
            <div className={`flex flex-col items-center justify-center h-64 ${textMuted} border-2 border-dashed ${borderCol} rounded-xl ${darkMode ? 'bg-slate-800/50' : 'bg-slate-50'}`}>
              <div className={`p-4 rounded-full mb-4 shadow-sm ${darkMode ? 'bg-slate-700' : 'bg-white'}`}>
                <Folder className="w-8 h-8 text-indigo-400" />
              </div>
              <h3 className={`text-lg font-medium ${textMain}`}>No files yet</h3>
              <p className="text-sm mb-4">Upload your first photo or video.</p>
              <button 
                onClick={openCreateModal}
                className="text-indigo-500 font-medium text-sm hover:underline"
              >
                Upload File
              </button>
            </div>
          ) : (
            <div>
              <h2 className={`text-lg font-semibold ${textMain} mb-4`}>Gallery</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredFiles.map((file) => (
                  <div 
                    key={file.id}
                    onClick={() => openViewModal(file)}
                    className={`group ${cardBg} p-4 rounded-xl border ${borderCol} shadow-sm hover:shadow-md hover:border-indigo-400 transition-all cursor-pointer relative flex flex-col h-48`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className={`p-2 rounded-lg ${
                        file.type === 'secret' ? 'bg-amber-500/10 text-amber-600' : 
                        file.type === 'video' ? 'bg-purple-500/10 text-purple-500' :
                        file.type === 'image' ? 'bg-pink-500/10 text-pink-500' :
                        'bg-blue-500/10 text-blue-500'
                      }`}>
                        {file.type === 'secret' ? <Lock className="w-4 h-4" /> : 
                         file.type === 'video' ? <Video className="w-4 h-4" /> :
                         file.type === 'image' ? <ImageIcon className="w-4 h-4" /> :
                         <FileText className="w-4 h-4" />}
                      </div>
                      <button 
                        onClick={(e) => handleDelete(e, file)}
                        className="text-slate-400 hover:text-red-500 p-1 hover:bg-red-500/10 rounded transition-colors opacity-0 group-hover:opacity-100"
                        title="Delete file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    
                    <h3 className={`font-medium ${textMain} truncate mb-1`}>{file.name}</h3>
                    
                    {/* Content Preview */}
                    <div className="flex-1 overflow-hidden relative flex items-center justify-center bg-black/5 rounded-md">
                      {file.type === 'image' ? (
                        <div className="w-full h-full bg-slate-100 rounded-md overflow-hidden relative">
                           <img 
                             src={file.content} 
                             alt={file.name} 
                             className="absolute inset-0 w-full h-full object-cover" 
                           />
                        </div>
                      ) : file.type === 'video' ? (
                        <div className="w-full h-full bg-slate-900 rounded-md overflow-hidden relative flex items-center justify-center group-hover:opacity-90 transition-opacity">
                            <Play className="text-white w-8 h-8 opacity-70" />
                            <video src={file.content} className="absolute inset-0 w-full h-full object-cover -z-10" />
                        </div>
                      ) : (
                        <p className={`text-xs ${textMuted} line-clamp-3 p-2`}>
                          {file.type === 'secret' ? '••••••••••••' : file.content}
                        </p>
                      )}
                    </div>

                    <div className={`mt-2 flex items-center justify-between text-xs ${textMuted} border-t ${borderCol} pt-2`}>
                      <span className="capitalize">{file.type}</span>
                      <span>
                        {file.createdAt 
                          ? new Date(file.createdAt.seconds * 1000).toLocaleDateString() 
                          : 'Just now'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Connection Info Modal */}
      {isConnectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className={`${cardBg} rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col`}>
             <div className={`px-6 py-4 border-b ${borderCol} flex items-center justify-between ${darkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
              <h3 className={`font-semibold text-lg ${textMain}`}>
                Connect "Wedding Cam"
              </h3>
              <button onClick={() => setIsConnectModalOpen(false)} className={`${textMuted} hover:${textMain} p-1 rounded-full hover:bg-white/10 transition-colors`}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className={`p-4 rounded-lg ${darkMode ? 'bg-indigo-500/10' : 'bg-indigo-50'} flex items-start space-x-3`}>
                <Wifi className="w-6 h-6 text-indigo-500 mt-1" />
                <div>
                  <h4 className={`font-semibold text-sm ${textMain} mb-1`}>Video Support Enabled</h4>
                  <p className={`text-sm ${textMuted}`}>
                    We have switched to <strong>Firebase Storage</strong>. You must enable "Storage" in your Firebase Console for uploads to work.
                  </p>
                </div>
              </div>

              <div>
                <label className={`block text-xs font-semibold uppercase tracking-wider ${textMuted} mb-2`}>
                  Config Keys (Copy to your other app)
                </label>
                <div className={`p-3 rounded-lg border ${borderCol} ${inputBg} font-mono text-xs ${textMain} overflow-x-auto whitespace-pre`}>
                  {`const firebaseConfig = {
  // Common Keys
  apiKey: "AIzaSy...",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com", // CRITICAL FOR VIDEO
  appId: "..."
};`}
                </div>
              </div>
            </div>
            <div className={`px-6 py-4 border-t ${borderCol} flex justify-end ${darkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
               <button 
                 onClick={() => setIsConnectModalOpen(false)} 
                 className="px-4 py-2 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 shadow-sm"
               >
                 Got it
               </button>
             </div>
          </div>
        </div>
      )}

      {/* Editor/Creator Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className={`${cardBg} rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]`}>
            <div className={`px-6 py-4 border-b ${borderCol} flex items-center justify-between ${darkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
              <h3 className={`font-semibold text-lg ${textMain}`}>
                {viewFile ? 'View File' : isUploading ? 'Uploading...' : 'New Upload'}
              </h3>
              {!isUploading && (
                <button onClick={closeModal} className={`${textMuted} hover:${textMain} p-1 rounded-full hover:bg-white/10 transition-colors`}>
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            
            <div className="p-6 flex-1 overflow-y-auto space-y-4">
              {isUploading ? (
                <div className="flex flex-col items-center justify-center h-64 space-y-4">
                  <div className="w-full max-w-xs bg-gray-200 rounded-full h-2.5 dark:bg-gray-700">
                    <div className="bg-indigo-600 h-2.5 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }}></div>
                  </div>
                  <p className={`text-sm ${textMuted}`}>Uploading {fileName}... {Math.round(uploadProgress)}%</p>
                </div>
              ) : (
                <>
                  <div>
                    <label className={`block text-sm font-medium ${textMuted} mb-1`}>Filename</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={fileName}
                        onChange={(e) => !viewFile && setFileName(e.target.value)}
                        placeholder="e.g., Reception Video"
                        readOnly={!!viewFile}
                        className={`w-full pl-10 pr-4 py-2 rounded-lg border ${viewFile ? `${inputBg} border-transparent` : `${borderCol} bg-transparent focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500`} transition-all ${textMain}`}
                      />
                      <FileIcon className={`absolute left-3 top-1/2 transform -translate-y-1/2 ${textMuted} w-4 h-4`} />
                    </div>
                  </div>

                  {!viewFile && (
                    <div>
                      <label className={`block text-sm font-medium ${textMuted} mb-1`}>Type</label>
                      <div className="flex space-x-2">
                         <label className={`flex-1 py-2 px-3 rounded-lg border flex items-center justify-center space-x-2 transition-all cursor-pointer ${fileType === 'image' ? 'bg-pink-500/10 border-pink-500 text-pink-500' : `${borderCol} ${textMuted} hover:${bgMain}`}`}>
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, 'image')}
                            />
                            <ImageIcon className="w-4 h-4" />
                            <span>Photo</span>
                        </label>
                        <label className={`flex-1 py-2 px-3 rounded-lg border flex items-center justify-center space-x-2 transition-all cursor-pointer ${fileType === 'video' ? 'bg-purple-500/10 border-purple-500 text-purple-500' : `${borderCol} ${textMuted} hover:${bgMain}`}`}>
                            <input 
                              type="file" 
                              accept="video/*" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, 'video')}
                            />
                            <Video className="w-4 h-4" />
                            <span>Video</span>
                        </label>
                        <button
                          onClick={() => { setFileType('text'); setPendingFile(null); setFileContent(''); }}
                          className={`flex-1 py-2 px-3 rounded-lg border flex items-center justify-center space-x-2 transition-all ${fileType === 'text' ? 'bg-indigo-500/10 border-indigo-500 text-indigo-500' : `${borderCol} ${textMuted} hover:${bgMain}`}`}
                        >
                          <FileText className="w-4 h-4" />
                          <span>Note</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex-1 min-h-[200px]">
                    <label className={`block text-sm font-medium ${textMuted} mb-1`}>Content</label>
                    
                    {fileType === 'image' || (viewFile?.type === 'image') ? (
                       <div className={`w-full h-64 rounded-lg border flex items-center justify-center overflow-hidden bg-black`}>
                          {fileContent ? (
                            <img src={fileContent} alt="Preview" className="max-w-full max-h-full object-contain" />
                          ) : (
                            <div className="text-center text-slate-500">
                              <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                              <p>Select a photo</p>
                            </div>
                          )}
                       </div>
                    ) : fileType === 'video' || (viewFile?.type === 'video') ? (
                       <div className={`w-full h-64 rounded-lg border flex items-center justify-center overflow-hidden bg-black`}>
                          {fileContent ? (
                            <video src={fileContent} controls className="max-w-full max-h-full" />
                          ) : (
                            <div className="text-center text-slate-500">
                              <Video className="w-12 h-12 mx-auto mb-2 opacity-50" />
                              <p>Select a video</p>
                            </div>
                          )}
                       </div>
                    ) : (
                      <textarea
                        value={fileContent}
                        onChange={(e) => !viewFile && setFileContent(e.target.value)}
                        readOnly={!!viewFile}
                        placeholder="Type your content here..."
                        className={`w-full h-64 p-4 rounded-lg border ${viewFile ? `${inputBg} border-transparent` : `${borderCol} bg-transparent focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500`} resize-none font-mono text-sm ${textMain}`}
                      />
                    )}
                  </div>
                </>
              )}
            </div>

            {!viewFile && !isUploading && (
              <div className={`px-6 py-4 border-t ${borderCol} flex justify-end ${darkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
                <button 
                  onClick={closeModal} 
                  className={`mr-3 px-4 py-2 ${textMuted} font-medium hover:bg-white/10 rounded-lg transition-colors`}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSave}
                  disabled={!fileName.trim() || !fileContent.trim()}
                  className="px-4 py-2 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Save to Drive</span>
                </button>
              </div>
            )}
            {viewFile && (
               <div className={`px-6 py-4 border-t ${borderCol} flex justify-end ${darkMode ? 'bg-slate-800' : 'bg-slate-50'}`}>
               <button 
                 onClick={closeModal} 
                 className={`px-4 py-2 ${bgMain} border ${borderCol} ${textMain} font-medium hover:opacity-80 rounded-lg transition-colors shadow-sm`}
               >
                 Close
               </button>
             </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}