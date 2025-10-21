import { useNavigate, Link } from 'react-router-dom';
import React, { useState, useRef, useEffect } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import axios from 'axios';
import { serverUrl } from '../App';

const Dashboard = () => {
  const navigate = useNavigate();
  const [showWebcam, setShowWebcam] = useState(false);
  const webcamRef = useRef(null);
  const webcamCanvasRef = useRef(null);
  const [faceCount, setFaceCount] = useState(null);
  const [liveDetecting, setLiveDetecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadedImage, setUploadedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  // Change from single image string to array to hold multiple captured images
  const [resultImages, setResultImages] = useState([]);  // Will now store { image, timestamp, faceCount }
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const imageCanvasRef = useRef(null);

  const videoConstraints = {
    width: 640,
    height: 480,
    facingMode: "user",
  };

  // Load face-api.js models
  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = '/models';
      try {
        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        console.log('FaceAPI models loaded from', MODEL_URL);
      } catch (err) {
        const CDN_MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights';
        await faceapi.nets.tinyFaceDetector.loadFromUri(CDN_MODEL_URL);
        console.log('Loaded FaceAPI models from CDN');
      }
    };
    loadModels();
  }, []);

  // Auto detect from webcam stream
  useEffect(() => {
    let animationId;

    const detectFromVideo = async () => {
      if (!webcamRef.current || !webcamRef.current.video || webcamRef.current.video.readyState !== 4) {
        animationId = requestAnimationFrame(detectFromVideo);
        return;
      }

      const video = webcamRef.current.video;

      const detections = await faceapi.detectAllFaces(
        video,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
      );

      drawDetectionsOnCanvas(webcamCanvasRef, detections, video.videoWidth, video.videoHeight);
      setFaceCount(detections.length);

      animationId = requestAnimationFrame(detectFromVideo);
    };

    if (showWebcam) {
      setLiveDetecting(true);
      detectFromVideo();
    } else {
      setLiveDetecting(false);
      cancelAnimationFrame(animationId);
    }

    return () => cancelAnimationFrame(animationId);
  }, [showWebcam]);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedFile(file);

    const reader = new FileReader();
    reader.onloadend = () => {
      const imageDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        setUploadedImage(imageDataUrl);
        setImagePreview(imageDataUrl);
        // Clear any previous detections when new image is uploaded
        setFaceCount(null);
        if (imageCanvasRef.current) {
          imageCanvasRef.current.width = img.width;
          imageCanvasRef.current.height = img.height;
          const ctx = imageCanvasRef.current.getContext('2d');
          ctx.clearRect(0, 0, img.width, img.height);
        }
      };
      img.src = imageDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const uploadFile = async () => {
    if (!selectedFile) return alert('No file selected');
    setUploading(true);
    try {
      const form = new FormData();
      form.append('image', selectedFile);

      const res = await axios.post(`${serverUrl}/api/upload`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.fileUrl) {
        setImagePreview(res.data.fileUrl);
        setUploadedImage(res.data.fileUrl);
        return res.data.fileUrl;
      }
      return null;
    } catch (err) {
      alert('Upload failed: ' + (err.response?.data?.message || err.message));
      return null;
    } finally {
      setUploading(false);
    }
  };

  const detectFaces = async (base64Image, canvasRef) => {
    setLoading(true);
    const img = new Image();
    img.src = base64Image;

    img.onload = async () => {
      try {
        // Create a canvas to combine image and detections
        const combinedCanvas = document.createElement("canvas");
        combinedCanvas.width = img.width;
        combinedCanvas.height = img.height;
        const ctx = combinedCanvas.getContext("2d");

        // Draw the original image
        ctx.drawImage(img, 0, 0);

        // Detect faces
        const detections = await faceapi.detectAllFaces(
          img,
          new faceapi.TinyFaceDetectorOptions()
        );

        // Draw detections on the canvas
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'lime';
        ctx.fillStyle = 'rgba(0,255,0,0.1)';

        detections.forEach(det => {
          const { x, y, width, height } = det.box;
          ctx.strokeRect(x, y, width, height);
          ctx.fillRect(x, y, width, height);

          const score = det.score || 0;
          const label = `Face ${Math.round(score * 100)}%`;
          ctx.font = '16px Arial';
          ctx.fillStyle = 'white';
          ctx.strokeStyle = 'black';
          ctx.lineWidth = 3;
          ctx.strokeText(label, x, y > 20 ? y - 10 : y + 30);
          ctx.fillText(label, x, y > 20 ? y - 10 : y + 30);
        });

        // Convert to data URL and add to results
        const dataUrl = combinedCanvas.toDataURL("image/jpeg");
        setResultImages(prev => [...prev, dataUrl]);

        // Draw on preview canvas too
        drawDetectionsOnCanvas(canvasRef, detections, img.width, img.height);
        setFaceCount(detections.length);
      } catch (err) {
        console.error('Detection error:', err);
        setFaceCount(0);
      } finally {
        setLoading(false);
      }
    };

    img.onerror = () => {
      console.error('Error loading image');
      setFaceCount(0);
      setLoading(false);
    };
  };

 const handleUploadedImageDetect = async () => {
  if (!selectedFile && !uploadedImage) return alert('No image selected');

  let imageForDetect = uploadedImage;

  if (selectedFile) {
    const fileUrl = await uploadFile();
    if (!fileUrl) return;
    imageForDetect = fileUrl;
  }

  if (imageForDetect) {
    detectFaces(imageForDetect, imageCanvasRef);

    // ✅ Add uploaded image to resultImages (history)
    setResultImages(prev => [...prev, imageForDetect]);
  }
};

  const drawDetectionsOnCanvas = (canvasRef, detections, width, height) => {
    const canvas = canvasRef?.current;
    if (!canvas) return;

    const displayWidth = 256; // Match the image display width
    const scale = displayWidth / width;
    const displayHeight = height * scale;

    canvas.width = displayWidth;
    canvas.height = displayHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'lime';
    ctx.fillStyle = 'rgba(0,255,0,0.1)';

    detections.forEach(det => {
      const { x, y, width: boxWidth, height: boxHeight } = det.box;
      const scaledX = x * scale;
      const scaledY = y * scale;
      const scaledWidth = boxWidth * scale;
      const scaledHeight = boxHeight * scale;
      
      ctx.strokeRect(scaledX, scaledY, scaledWidth, scaledHeight);
      ctx.fillRect(scaledX, scaledY, scaledWidth, scaledHeight);

      const score = det.score || 0;
      const label = `Face ${Math.round(score * 100)}%`;
      ctx.font = '12px Arial';
      ctx.fillStyle = 'white';
      ctx.strokeStyle = 'black';
      ctx.lineWidth = 3;
      const labelY = scaledY > 10 ? scaledY - 5 : scaledY + 15;
      ctx.strokeText(label, scaledX, labelY);
      ctx.fillText(label, scaledX, labelY);
      ctx.fillStyle = 'rgba(0,255,0,0.1)';
      ctx.strokeStyle = 'lime';
      ctx.lineWidth = 2;
    });
  };

  // Delete a detection result image by index
  const handleDeleteResultImage = (idx) => {
    setResultImages(prev => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Navbar */}
      <nav className="bg-zinc-700 shadow-md px-6 py-4 flex justify-between items-center">
        <div className="text-xl font-bold text-white">Face Detection Web App</div>
        <div className="space-x-4">
          <Link to="/login">
            <button className="px-4 py-2 text-blue-600 border border-blue-600 rounded hover:bg-blue-600 hover:text-white transition">
              Login
            </button>
          </Link>
          <Link to="/register">
            <button className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition">
              Register
            </button>
          </Link>
        </div>
      </nav>

      {/* Main Content */}
      <div className="flex flex-col items-center justify-center p-6">
        <h1 className="text-3xl font-bold mb-6">Welcome to Face Detection Dashboard</h1>

        <div className="grid md:grid-cols-2 gap-8 w-full max-w-4xl">
          {/* Webcam Section */}
          <div className="border border-gray-400 rounded shadow-lg p-4 bg-white flex flex-col items-center">
            <h2 className="text-xl font-semibold mb-2">Webcam</h2>
            {!showWebcam ? (
              <button
                onClick={() => setShowWebcam(true)}
                className="mt-2 px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Start Webcam
              </button>
            ) : (
              <>
                <div className="relative">
                  <Webcam
                    audio={false}
                    ref={webcamRef}
                    screenshotFormat="image/jpeg"
                    videoConstraints={videoConstraints}
                    className="rounded"
                  />
                  <canvas
                    ref={webcamCanvasRef}
                    className="absolute top-0 left-0 pointer-events-none"
                    style={{ width: '100%', height: '100%' }}
                  />
                </div>
                <button
                  onClick={() => {
                    const video = webcamRef.current.video;
                    const overlayCanvas = webcamCanvasRef.current;

                    const combinedCanvas = document.createElement("canvas");
                    combinedCanvas.width = video.videoWidth;
                    combinedCanvas.height = video.videoHeight;
                    const ctx = combinedCanvas.getContext("2d");

                    ctx.drawImage(video, 0, 0, combinedCanvas.width, combinedCanvas.height);
                    ctx.drawImage(overlayCanvas, 0, 0, combinedCanvas.width, combinedCanvas.height);

                    const dataUrl = combinedCanvas.toDataURL("image/jpeg");
                    
                    // Create new capture with timestamp
                    const newCapture = {
                      image: dataUrl,
                      timestamp: new Date().toLocaleString(),
                      faceCount: faceCount || 0
                    };

                    // Add new captured photo with metadata
                    setResultImages(prev => [...prev, newCapture]);
                  }}
                  className="mt-4 px-6 py-2 bg-green-600 text-white rounded hover:bg-green-700"
                >
                  Capture Face
                </button>

                <button
                  onClick={() => setShowWebcam(false)}
                  className="mt-2 px-6 py-2 bg-red-600 text-white rounded hover:bg-red-700"
                >
                  Stop Webcam
                </button>
                {liveDetecting && (
                  <div className="mt-2 text-lg font-semibold text-blue-700">
                    Live Faces Detected: {faceCount ?? '-'}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Upload Section */}
          <div className="border border-gray-400 rounded shadow-lg p-4 bg-white flex flex-col items-center">
            <h2 className="text-xl font-semibold mb-2">Upload Image</h2>
            <input
              type="file"
              accept="image/"
              onChange={handleImageUpload}
              className="mb-4"
            />
            {imagePreview && (
              <div className="relative">
                <div className="relative inline-block">
                  <div className="relative inline-block">

                    
{/* <img src={uploadedImage} alt="Uploaded" className="w-64 h-auto rounded shadow mb-2" /> */}




                    {/* <img
                      src={imagePreview}
                      alt="Preview"
                      className="w-64 h-auto rounded shadow mb-2"
                      style={{ display: 'block' }}
                    /> */}
                    <canvas
                      ref={imageCanvasRef}
                      className="absolute top-0 left-0 pointer-events-none"
                      style={{
                        width: '256px',
                        height: '100%',
                        objectFit: 'contain'
                      }}
                    />
                  </div>
                </div>
                {typeof faceCount === 'number' && (
                  <div className="mt-2 text-lg font-medium text-gray-700">
                    Faces Detected: <span className="font-bold text-blue-700">{faceCount}</span>
                  </div>
                )}
              </div>
            )}
            {loading && (
              <div className="mt-2 text-blue-600 font-medium">
                Detecting faces...
              </div>
            )}
            <button
              onClick={handleUploadedImageDetect}
              className="mt-4 px-6 py-2 bg-green-600 text-white rounded hover:bg-green-700"
            >
            (Uploade Image)
            </button>
          </div>
        </div>

        {/* Detection Results for Multiple Captures */}
        {resultImages.length > 0 && (
          <div className="mt-10 w-full max-w-4xl text-center">
            <h2 className="text-2xl font-semibold mb-4">Detection Results(History result)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {resultImages.map((result, idx) => (
                <div key={idx} className="relative inline-block group bg-white p-4 rounded-lg shadow-lg">
                  <img
                    src={result.image}
                    alt={`Detection Result ${idx + 1}`}
                    className="w-full rounded shadow-md"
                  />
                  <div className="mt-2 text-left">
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Time:</span> {result.timestamp}
                    </p>
                    <p className="text-sm text-gray-600">
                      <span className="font-medium">Faces:</span> {result.faceCount}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteResultImage(idx)}
                    className="absolute top-2 right-2 bg-red-600 text-white rounded-full px-2 py-1 text-sm opacity-90 hover:opacity-100 z-10 shadow"
                    title="Delete image"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
