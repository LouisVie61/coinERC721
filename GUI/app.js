// Config
const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9"; // Hardhat local
const EXPECTED_CHAIN_ID = "0x7a69"; // 31337

let ethersRef, provider, signer, contract, ABI;
let isV6 = false;

// Helpers
const $ = (id) => document.getElementById(id);
const short = (addr = "") => (addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "");
const setText = (id, text) => {
  const el = $(id);
  if (el) el.textContent = text;
};
const setStatus = (text) => setText("status", text);

function enableActions(enabled) {
  const mintBtn = $("mintBtn");
  const transferBtn = $("transferBtn");
  if (mintBtn) mintBtn.disabled = !enabled;
  if (transferBtn) transferBtn.disabled = !enabled;
}

function setUiConnected(addr) {
  const wb = $("walletBox");
  if (wb && wb.style) wb.style.display = "block";
  setText("addr", short(addr));
  enableActions(true);
}

async function loadScript(src) {
  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function loadEthers() {
  if (!window.ethers) {
    // Load UMD build (v5) to avoid ESM 'export' parsing errors
    await loadScript("https://cdn.jsdelivr.net/npm/ethers@5.7.2/dist/ethers.umd.min.js");
  }
  // Detect version
  isV6 = !!window.ethers.BrowserProvider;
  return window.ethers;
}

async function loadAbi() {
  const res = await fetch("./MyNFT.json", { cache: "no-cache" });
  const artifact = await res.json();
  return artifact.abi || artifact;
}

async function ensureNetwork() {
  const current = await window.ethereum.request({ method: "eth_chainId" });
  if (current !== EXPECTED_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: EXPECTED_CHAIN_ID }],
      });
    } catch (e) {
      if (e.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: EXPECTED_CHAIN_ID,
              chainName: "Hardhat Localhost 31337",
              rpcUrls: ["http://127.0.0.1:8545"],
              nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
            },
          ],
        });
      } else {
        throw e;
      }
    }
  }
}

function makeProvider() {
  return isV6
    ? new ethersRef.BrowserProvider(window.ethereum)
    : new ethersRef.providers.Web3Provider(window.ethereum);
}

function formatEther(v) {
  return isV6 ? ethersRef.formatEther(v) : ethersRef.utils.formatEther(v);
}

async function setupContract(runner) {
  contract = new ethersRef.Contract(CONTRACT_ADDRESS, ABI, runner);
}

async function onConnectClick() {
  try {
    if (!window.ethereum) {
      alert("🦊 Vui lòng cài MetaMask trước!");
      return;
    }

    await window.ethereum.request({ method: "eth_requestAccounts" });
    await ensureNetwork();

    provider = makeProvider();
    signer = await (isV6 ? provider.getSigner() : provider.getSigner());
    await setupContract(signer);

    const userAddr = await signer.getAddress();
    setUiConnected(userAddr);

    const balance = await provider.getBalance(userAddr);
    setText("ethBal", formatEther(balance));

    setStatus("🦊✅ MetaMask Connected");
  } catch (err) {
    console.error(err);
    setStatus("❌ MetaMask Error: " + (err?.message || err));
  }
}

function wireWalletEvents() {
  if (!window.ethereum) return;

  window.ethereum.on("accountsChanged", async (accounts) => {
    try {
      if (!accounts.length) {
        setStatus("🔌 Wallet disconnected");
        enableActions(false);
        return;
      }
      provider = makeProvider();
      signer = await provider.getSigner();
      await setupContract(signer);

      const addr = await signer.getAddress();
      setUiConnected(addr);

      const balance = await provider.getBalance(addr);
      setText("ethBal", formatEther(balance));

      setStatus("🔁 Account switched");
    } catch (e) {
      console.error(e);
      setStatus("❌ Account change error");
    }
  });

  window.ethereum.on("chainChanged", () => {
    window.location.reload();
  });
}

async function onMintClick() {
  if (!contract || !signer) return alert("⚠️ Vui lòng kết nối ví trước!");
  const uri = ($("mintURI")?.value || "").trim();
  if (!uri) return alert("Nhập IPFS metadata URI!");

  try {
    setStatus("⏳ Đang gửi giao dịch mint...");
    const to = await signer.getAddress();
    const tx = await contract.mintNFT(to, uri);
    console.log("Mint TX:", tx.hash);
    await tx.wait();
    setStatus("✅ Mint thành công!");
  } catch (err) {
    console.error(err);
    setStatus("❌ Mint thất bại!");
  }
}

async function onTransferClick() {
  if (!contract || !signer) return alert("⚠️ Vui lòng kết nối ví trước!");
  const tokenId = ($("tokenId")?.value || "").trim();
  const to = ($("toAddress")?.value || "").trim();
  if (!tokenId || !to) return alert("Nhập Token ID và địa chỉ người nhận!");

  try {
    setStatus("⏳ Đang gửi giao dịch transfer...");
    const from = await signer.getAddress();
    const tx = await contract["safeTransferFrom(address,address,uint256)"](from, to, tokenId);
    console.log("Transfer TX:", tx.hash);
    await tx.wait();
    setStatus("✅ Chuyển NFT thành công!");
  } catch (err) {
    console.error(err);
    setStatus("❌ Chuyển thất bại!");
  }
}

async function init() {
  try {
    ethersRef = await loadEthers();
    ABI = await loadAbi();
  } catch (e) {
    console.error("Failed to load dependencies:", e);
    setStatus("❌ Không tải được thư viện/ABI");
    return;
  }

  enableActions(false);
  $("connect")?.addEventListener("click", onConnectClick);
  $("mintBtn")?.addEventListener("click", onMintClick);
  $("transferBtn")?.addEventListener("click", onTransferClick);
  wireWalletEvents();
}

document.addEventListener("DOMContentLoaded", init);