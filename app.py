
from flask import Flask, render_template, request, redirect, jsonify, send_file
import sqlite3
import string
import random
import io
import qrcode
import re
from urllib.parse import urlparse

app = Flask(__name__)

DATABASE = "database/links.db"


def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS links (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            short_code TEXT UNIQUE NOT NULL,
            original_url TEXT NOT NULL,
            clicks INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()


def generate_code(length=6):
    characters = string.ascii_letters + string.digits

    conn = get_db()
    while True:
        code = ''.join(random.choices(characters, k=length))
        exists = conn.execute(
            "SELECT id FROM links WHERE short_code = ?", (code,)
        ).fetchone()

        if not exists:
            conn.close()
            return code


def validate_url(url):
    parsed = urlparse(url)
    return (
        parsed.scheme in ("http", "https")
        and bool(parsed.netloc)
        and "." in parsed.netloc
    )


@app.route("/")
def home():
    conn = get_db()
    links = conn.execute(
        "SELECT * FROM links ORDER BY id DESC"
    ).fetchall()
    conn.close()

    return render_template("index.html", links=links)



@app.route("/shorten", methods=["POST"])
def shorten():
    data = request.get_json(silent=True) or {}

    original_url = data.get("url", "").strip()
    custom_alias = data.get("alias", "").strip()

    if not original_url:
        return jsonify({"error": "Please enter a URL."}), 400

    if not validate_url(original_url):
        return jsonify({"error": "Please enter a valid HTTP or HTTPS URL."}), 400

    # Validate custom alias
    if custom_alias:
        if not re.fullmatch(r"[A-Za-z0-9_-]{3,30}", custom_alias):
            return jsonify({
                "error": "Alias must be 3-30 characters using letters, numbers, hyphens or underscores."
            }), 400

        if custom_alias.lower() in {
            "api", "qr", "static", "shorten", "favicon.ico"
        }:
            return jsonify({"error": "This alias is reserved. Choose another one."}), 400

    conn = get_db()

    # Reuse an existing link for the same original URL
    existing = conn.execute(
        "SELECT short_code FROM links WHERE original_url = ?",
        (original_url,)
    ).fetchone()

    if existing:
        code = existing["short_code"]

    else:
        if custom_alias:
            code = custom_alias

            # Check whether alias is already taken
            taken = conn.execute(
                "SELECT id FROM links WHERE short_code = ?",
                (code,)
            ).fetchone()

            if taken:
                conn.close()
                return jsonify({
                    "error": "This custom alias is already taken."
                }), 409

        else:
            code = generate_code()

        conn.execute(
            "INSERT INTO links (short_code, original_url) VALUES (?, ?)",
            (code, original_url)
        )
        conn.commit()

    conn.close()

    return jsonify({
        "short_url": request.host_url + code,
        "short_code": code
    })



@app.route("/<short_code>")
def redirect_url(short_code):
    conn = get_db()

    link = conn.execute(
        "SELECT original_url FROM links WHERE short_code = ?",
        (short_code,)
    ).fetchone()

    if not link:
        conn.close()
        return "Short link not found.", 404

    original_url = link["original_url"]

    conn.execute(
        "UPDATE links SET clicks = clicks + 1 WHERE short_code = ?",
        (short_code,)
    )
    conn.commit()
    conn.close()

    return redirect(original_url)


@app.route("/api/links")
def get_links():
    conn = get_db()
    links = conn.execute(
        "SELECT * FROM links ORDER BY id DESC"
    ).fetchall()
    conn.close()

    return jsonify([dict(link) for link in links])


@app.route("/api/links/<short_code>", methods=["DELETE"])
def delete_link(short_code):
    conn = get_db()
    cursor = conn.execute(
        "DELETE FROM links WHERE short_code = ?", (short_code,)
    )
    conn.commit()
    conn.close()

    if cursor.rowcount == 0:
        return jsonify({"error": "Link not found."}), 404

    return jsonify({"message": "Link deleted successfully."})

@app.route("/qr/<short_code>")
def generate_qr(short_code):
    conn = get_db()

    link = conn.execute(
        "SELECT short_code FROM links WHERE short_code = ?",
        (short_code,)
    ).fetchone()

    conn.close()

    if not link:
        return jsonify({"error": "Short link not found."}), 404

    short_url = request.host_url + short_code

    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=4
    )

    qr.add_data(short_url)
    qr.make(fit=True)

    image = qr.make_image(
        fill_color="#111827",
        back_color="white"
    )

    image_buffer = io.BytesIO()
    image.save(image_buffer, format="PNG")
    image_buffer.seek(0)

    return send_file(
        image_buffer,
        mimetype="image/png",
        download_name=f"{short_code}_QR.png"
    )

if __name__ == "__main__":
    init_db()
    app.run(debug=True)
