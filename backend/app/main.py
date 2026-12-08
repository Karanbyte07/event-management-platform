from fastapi import FastAPI


app = FastAPI(
    title = "Event Management Platform",
    description = "An API for managing events, attendees, and related functionalities.",
)

@app.get("/")
def home():
    return{
        "message": "Event Management Platform is running."
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }
