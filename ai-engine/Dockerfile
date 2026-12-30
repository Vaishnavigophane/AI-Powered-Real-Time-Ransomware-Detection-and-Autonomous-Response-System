FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.6.0+cpu \
 && pip install --no-cache-dir -r requirements.txt
RUN useradd --create-home --uid 10001 sentra
COPY --chown=sentra:sentra app ./app
COPY --chown=sentra:sentra train_mlran.py train_pytorch.py train_model.py ./
USER sentra
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
