
const shortenForm = document.getElementById("shortenForm");
const urlInput = document.getElementById("urlInput");
const customAlias = document.getElementById("customAlias");
const shortenBtn = document.getElementById("shortenBtn");
const message = document.getElementById("message");
const resultBox = document.getElementById("resultBox");
const shortUrl = document.getElementById("shortUrl");
const copyBtn = document.getElementById("copyBtn");
const linksTable = document.getElementById("linksTable");
const totalLinks = document.getElementById("totalLinks");
const totalClicks = document.getElementById("totalClicks");
const refreshBtn = document.getElementById("refreshBtn");
const qrBtn = document.getElementById("qrBtn");
const qrBox = document.getElementById("qrBox");
const qrImage = document.getElementById("qrImage");
const downloadQR = document.getElementById("downloadQR");
function showMessage(text, isError = false) {
    message.textContent = text;
    message.style.color = isError ? "#ff7777" : "#4ade80";
}

async function shortenUrl(event) {
    event.preventDefault();

    const url = urlInput.value.trim();

    if (!url) {
        showMessage("Please enter a URL.", true);
        return;
    }

    shortenBtn.disabled = true;
    shortenBtn.textContent = "Shortening...";
    showMessage("");

    resultBox.classList.add("hidden");

    try {
        const response = await fetch("/shorten", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ url: url, alias: customAlias.value.trim() })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to shorten URL.");
        }

        shortUrl.textContent = data.short_url;
        shortUrl.href = data.short_url;

        resultBox.classList.remove("hidden");
        showMessage("Your short link is ready!");

        urlInput.value = "";
        customAlias.value = "";

        await loadLinks();

    } catch (error) {
        showMessage(error.message, true);
    } finally {
        shortenBtn.disabled = false;
        shortenBtn.innerHTML = 'Shorten URL <span>→</span>';
    }
}

async function copyLink() {
    const link = shortUrl.textContent;

    try {
        await navigator.clipboard.writeText(link);
        copyBtn.textContent = "Copied!";

        setTimeout(() => {
            copyBtn.textContent = "Copy link";
        }, 1800);

    } catch (error) {
        showMessage("Unable to copy. Please copy the link manually.", true);
    }
}

function createCell(content) {
    const cell = document.createElement("td");
    cell.textContent = content;
    return cell;
}

async function loadLinks() {
    linksTable.innerHTML = `
        <tr>
            <td colspan="4" class="empty-state">Loading links...</td>
        </tr>
    `;

    try {
        const response = await fetch("/api/links");

        if (!response.ok) {
            throw new Error("Could not load links.");
        }

        const links = await response.json();

        linksTable.innerHTML = "";

        totalLinks.textContent = links.length;

        const clicks = links.reduce(
            (sum, link) => sum + Number(link.clicks || 0),
            0
        );

        totalClicks.textContent = clicks;

        if (links.length === 0) {
            linksTable.innerHTML = `
                <tr>
                    <td colspan="4" class="empty-state">
                        No links yet. Create your first short link!
                    </td>
                </tr>
            `;
            return;
        }

        links.forEach(link => {
            const row = document.createElement("tr");

            const shortCell = document.createElement("td");
            const shortAnchor = document.createElement("a");

            shortAnchor.href = `/${encodeURIComponent(link.short_code)}`;
            shortAnchor.textContent = `${window.location.origin}/${link.short_code}`;
            shortAnchor.target = "_blank";
            shortAnchor.rel = "noopener noreferrer";

            shortCell.appendChild(shortAnchor);

            const originalCell = document.createElement("td");
            const originalAnchor = document.createElement("a");

            originalAnchor.href = link.original_url;
            originalAnchor.textContent = link.original_url;
            originalAnchor.target = "_blank";
            originalAnchor.rel = "noopener noreferrer";

            originalCell.appendChild(originalAnchor);

            const clickCell = createCell(link.clicks);

            const actionCell = document.createElement("td");
            const deleteButton = document.createElement("button");

            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-btn";

            deleteButton.addEventListener("click", () => {
                deleteLink(link.short_code);
            });

            actionCell.appendChild(deleteButton);

            row.append(shortCell, originalCell, clickCell, actionCell);
            linksTable.appendChild(row);
        });

    } catch (error) {
        linksTable.innerHTML = `
            <tr>
                <td colspan="4" class="empty-state">
                    ${error.message}
                </td>
            </tr>
        `;
    }
}

async function deleteLink(code) {
    const confirmed = confirm("Are you sure you want to delete this link?");

    if (!confirmed) return;

    try {
        const response = await fetch(
            `/api/links/${encodeURIComponent(code)}`,
            { method: "DELETE" }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not delete link.");
        }

        showMessage("Link deleted successfully!");
        await loadLinks();

    } catch (error) {
        showMessage(error.message, true);
    }
}


async function generateQRCode() {
    const link = shortUrl.textContent;

    if (!link) {
        showMessage("Create a short link first.", true);
        return;
    }

    const shortCode = link.split("/").pop();

    qrBtn.disabled = true;
    qrBtn.textContent = "Generating...";

    try {
        const response = await fetch(`/qr/${encodeURIComponent(shortCode)}`);

        if (!response.ok) {
            throw new Error("Unable to generate QR code.");
        }

        const imageBlob = await response.blob();
        const imageURL = URL.createObjectURL(imageBlob);

        qrImage.src = imageURL;
        downloadQR.href = imageURL;
        downloadQR.download = `${shortCode}_QR.png`;

        qrBox.classList.remove("hidden");

    } catch (error) {
        showMessage(error.message, true);
    } finally {
        qrBtn.disabled = false;
        qrBtn.textContent = "Generate QR";
    }
}

qrBtn.addEventListener("click", generateQRCode);

shortenForm.addEventListener("submit", shortenUrl);
copyBtn.addEventListener("click", copyLink);
refreshBtn.addEventListener("click", loadLinks);

loadLinks();
