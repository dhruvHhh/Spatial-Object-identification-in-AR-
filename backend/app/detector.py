from ultralytics import YOLO
from PIL import Image
import io

print("Loading YOLO model...")

model = YOLO("yolo11x.pt")

print("YOLO model loaded successfully!")


def detect_objects(image_bytes: bytes):
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

    results = model(image)

    detections = []

    for box in results[0].boxes:
        cls_id = int(box.cls[0])
        label = model.names[cls_id]
        confidence = float(box.conf[0])

        # Ignore weak detections
        if confidence < 0.6:
            continue

        x1, y1, x2, y2 = box.xyxy[0].tolist()

        detections.append({
            "label": label,
            "confidence": round(confidence, 3),
            "bbox": [
                round(x1, 2),
                round(y1, 2),
                round(x2, 2),
                round(y2, 2),
            ],
        })

    # Highest confidence first
    detections.sort(key=lambda x: x["confidence"], reverse=True)

    return detections
