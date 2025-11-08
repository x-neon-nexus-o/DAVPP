// Election DApp JavaScript
class ElectionDApp {
    constructor() {
        this.web3 = null;
        this.account = null;
        this.contract = null;
        this.contractAddress = null;
        this.contractABI = null;
        
        this.init();
    }

    async init() {
        this.setupEventListeners();
        await this.loadContractABI();
        await this.checkWalletConnection();
    }

    setupEventListeners() {
        // Wallet connection
        document.getElementById('connectWallet').addEventListener('click', () => this.connectWallet());
        
        // Admin functions
        document.getElementById('setStartTime').addEventListener('click', () => this.setStartTime());
        document.getElementById('setStopTime').addEventListener('click', () => this.setStopTime());
        
        // Candidate functions
        document.getElementById('registerCandidate').addEventListener('click', () => this.registerCandidate());
        document.getElementById('supportCandidate').addEventListener('click', () => this.supportCandidate());
        document.getElementById('getResults').addEventListener('click', () => this.getResults());
        
        // Listen for account changes
        if (window.ethereum) {
            window.ethereum.on('accountsChanged', () => this.handleAccountsChanged());
            window.ethereum.on('chainChanged', () => window.location.reload());
        }
    }

    async loadContractABI() {
        try {
            // Attempt to load the contract ABI from the artifacts folder (optional in this project)
            const response = await fetch('./artifacts/Election.json', { cache: 'no-store' });
            if (!response.ok) {
                // Artifacts not present (expected for demo mode) - safely skip blockchain init
                console.warn('Contract artifacts not found. Skipping on-chain initialization.');
                this.contractABI = null;
                this.contractAddress = null;
                return;
            }

            const contractData = await response.json();
            this.contractABI = contractData.abi;

            // Prefer address from artifact if present; otherwise require manual configuration
            if (contractData.address) {
                this.contractAddress = contractData.address;
            } else {
                this.contractAddress = null;
            }

            console.log('Contract ABI loaded successfully');
        } catch (error) {
            console.warn('Contract ABI not available; running without on-chain contract.');
            this.contractABI = null;
            this.contractAddress = null;
        }
    }

    async checkWalletConnection() {
        if (window.ethereum) {
            try {
                const accounts = await window.ethereum.request({ method: 'eth_accounts' });
                if (accounts.length > 0) {
                    this.account = accounts[0];
                    this.web3 = new Web3(window.ethereum);
                    await this.initContract();
                    this.updateUI();
                }
            } catch (error) {
                console.error('Error checking wallet connection:', error);
            }
        }
    }

    async connectWallet() {
        if (!window.ethereum) {
            this.showNotification('Please install MetaMask or another Web3 wallet!', 'error');
            return;
        }

        try {
            this.showLoading(true);
            
            // Check if we're on HTTPS or localhost
            const isSecureContext = window.isSecureContext || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
            
            if (!isSecureContext) {
                this.showNotification('Web3 requires HTTPS or localhost. Please use localhost or enable HTTPS.', 'error');
                return;
            }
            
            const accounts = await window.ethereum.request({ 
                method: 'eth_requestAccounts' 
            });
            
            this.account = accounts[0];
            this.web3 = new Web3(window.ethereum);
            
            await this.initContract();
            this.updateUI();
            this.showNotification('Wallet connected successfully!', 'success');
            
        } catch (error) {
            console.error('Error connecting wallet:', error);
            
            // Provide more specific error messages
            if (error.code === 4001) {
                this.showNotification('User rejected the connection request.', 'error');
            } else if (error.code === -32002) {
                this.showNotification('Connection request already pending. Please check MetaMask.', 'error');
            } else {
                this.showNotification('Failed to connect wallet. Please try again.', 'error');
            }
        } finally {
            this.showLoading(false);
        }
    }

    async initContract() {
        if (this.web3 && this.contractABI && this.contractAddress) {
            this.contract = new this.web3.eth.Contract(this.contractABI, this.contractAddress);
            await this.loadElectionData();
        } else {
            console.warn('Contract not initialized (missing ABI or address).');
        }
    }

    async loadElectionData() {
        try {
            await this.loadCandidates();
            await this.loadElectionStatus();
            await this.updateCandidateSelect();
        } catch (error) {
            console.error('Error loading election data:', error);
        }
    }

    async loadCandidates() {
        if (!this.contract) return;

        try {
            const candidatesCount = await this.contract.methods.candidatesCount().call();
            const candidatesGrid = document.getElementById('candidatesGrid');
            candidatesGrid.innerHTML = '';

            for (let i = 1; i <= candidatesCount; i++) {
                const candidate = await this.contract.methods.candidates(i).call();
                if (candidate.id !== '0x0000000000000000000000000000000000000000') {
                    await this.displayCandidate(candidate, i);
                }
            }

            // Update total candidates count
            document.getElementById('totalCandidates').textContent = candidatesCount;
            
        } catch (error) {
            console.error('Error loading candidates:', error);
        }
    }

    async displayCandidate(candidate, candidateId) {
        const candidatesGrid = document.getElementById('candidatesGrid');
        const candidateCard = document.createElement('div');
        candidateCard.className = `candidate-card ${candidate.supported ? 'supported' : ''}`;
        
        candidateCard.innerHTML = `
            <h3>${candidate.candidateName}</h3>
            <div class="candidate-info">
                <span class="candidate-address">${this.formatAddress(candidate.id)}</span>
                <span class="vote-count">${candidate.voteCount} votes</span>
            </div>
            <div class="candidate-actions">
                <button class="btn-vote" onclick="electionApp.voteForCandidate(${candidateId})" 
                        ${candidate.supported ? '' : 'disabled'}>
                    <i class="fas fa-vote-yea"></i> Vote
                </button>
                ${!candidate.supported ? `
                    <button class="btn-vote" onclick="electionApp.supportCandidateById(${candidateId})" 
                            style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);">
                        <i class="fas fa-handshake"></i> Support
                    </button>
                ` : ''}
            </div>
        `;
        
        candidatesGrid.appendChild(candidateCard);
    }

    async updateCandidateSelect() {
        const candidateSelect = document.getElementById('candidateSelect');
        candidateSelect.innerHTML = '<option value="">Select a candidate to support</option>';
        
        if (!this.contract) return;

        try {
            const candidatesCount = await this.contract.methods.candidatesCount().call();
            
            for (let i = 1; i <= candidatesCount; i++) {
                const candidate = await this.contract.methods.candidates(i).call();
                if (candidate.id !== '0x0000000000000000000000000000000000000000' && !candidate.supported) {
                    const option = document.createElement('option');
                    option.value = i;
                    option.textContent = candidate.candidateName;
                    candidateSelect.appendChild(option);
                }
            }
        } catch (error) {
            console.error('Error updating candidate select:', error);
        }
    }

    async loadElectionStatus() {
        if (!this.contract) return;

        try {
            const startTime = await this.contract.methods.startTime().call();
            const stopTime = await this.contract.methods.stopTime().call();
            const currentTime = Math.floor(Date.now() / 1000);

            document.getElementById('startTimeDisplay').textContent = this.formatTimestamp(startTime);
            document.getElementById('endTimeDisplay').textContent = stopTime > 0 ? this.formatTimestamp(stopTime) : 'Not set';

            let status = 'Not started';
            if (currentTime >= startTime) {
                if (stopTime > 0 && currentTime <= stopTime) {
                    status = 'Active';
                } else if (stopTime > 0 && currentTime > stopTime) {
                    status = 'Ended';
                } else {
                    status = 'Active (no end time)';
                }
            }

            document.getElementById('electionStatus').textContent = status;
            
            // Update admin panel visibility
            const adminPanel = document.getElementById('adminPanel');
            if (this.account) {
                // Check if current account is admin (you might want to add a method to check this)
                // For now, we'll show it to all connected users
                adminPanel.style.display = 'block';
            }

        } catch (error) {
            console.error('Error loading election status:', error);
        }
    }

    async registerCandidate() {
        const candidateName = document.getElementById('candidateName').value.trim();
        
        if (!candidateName) {
            this.showNotification('Please enter a candidate name!', 'error');
            return;
        }

        if (!this.contract) {
            this.showNotification('Please connect your wallet first!', 'error');
            return;
        }

        try {
            this.showLoading(true);
            
            const registrationFee = this.web3.utils.toWei('0.1', 'ether');
            
            const tx = await this.contract.methods.addCandidate(candidateName).send({
                from: this.account,
                value: registrationFee
            });

            this.showNotification('Candidate registered successfully!', 'success');
            document.getElementById('candidateName').value = '';
            
            await this.loadElectionData();
            
        } catch (error) {
            console.error('Error registering candidate:', error);
            this.showNotification('Failed to register candidate. Please try again.', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async supportCandidate() {
        const candidateId = document.getElementById('candidateSelect').value;
        
        if (!candidateId) {
            this.showNotification('Please select a candidate to support!', 'error');
            return;
        }

        await this.supportCandidateById(parseInt(candidateId));
    }

    async supportCandidateById(candidateId) {
        if (!this.contract) {
            this.showNotification('Please connect your wallet first!', 'error');
            return;
        }

        try {
            this.showLoading(true);
            
            const tx = await this.contract.methods.supportCandidate(candidateId).send({
                from: this.account
            });

            this.showNotification('Candidate supported successfully!', 'success');
            await this.loadElectionData();
            
        } catch (error) {
            console.error('Error supporting candidate:', error);
            this.showNotification('Failed to support candidate. Please try again.', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async voteForCandidate(candidateId) {
        if (!this.contract) {
            this.showNotification('Please connect your wallet first!', 'error');
            return;
        }

        try {
            this.showLoading(true);
            
            const tx = await this.contract.methods.vote(candidateId).send({
                from: this.account
            });

            this.showNotification('Vote cast successfully!', 'success');
            await this.loadElectionData();
            
        } catch (error) {
            console.error('Error voting:', error);
            this.showNotification('Failed to cast vote. Please try again.', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async getResults() {
        if (!this.contract) {
            this.showNotification('Please connect your wallet first!', 'error');
            return;
        }

        try {
            this.showLoading(true);
            
            const winner = await this.contract.methods.getResults().call();
            
            const winnerDisplay = document.getElementById('winnerDisplay');
            winnerDisplay.innerHTML = `
                <h3>🏆 Winner: ${winner.candidateName}</h3>
                <p>Address: ${this.formatAddress(winner.id)}</p>
                <p>Total Votes: ${winner.voteCount}</p>
            `;
            winnerDisplay.style.display = 'block';
            
            this.showNotification('Results loaded successfully!', 'success');
            
        } catch (error) {
            console.error('Error getting results:', error);
            this.showNotification('Failed to get results. Election might not be finished yet.', 'error');
        } finally {
            this.showLoading(false);
        }
    }

    async setStartTime() {
        const startTimeInput = document.getElementById('startTime');
        const startTime = new Date(startTimeInput.value).getTime() / 1000;
        
        if (!startTime || startTime <= 0) {
            this.showNotification('Please select a valid start time!', 'error');
            return;
        }

        await this.setTime('setStart', startTime);
    }

    async setStopTime() {
        const stopTimeInput = document.getElementById('stopTime');
        const stopTime = new Date(stopTimeInput.value).getTime() / 1000;
        
        if (!stopTime || stopTime <= 0) {
            this.showNotification('Please select a valid stop time!', 'error');
            return;
        }

        await this.setTime('setStop', stopTime);
    }

    async setTime(method, timestamp) {
        if (!this.contract) {
            this.showNotification('Please connect your wallet first!', 'error');
            return;
        }

        try {
            this.showLoading(true);
            
            const tx = await this.contract.methods[method === 'setStart' ? 'setStart' : 'setStop'](timestamp).send({
                from: this.account
            });

            this.showNotification(`${method === 'setStart' ? 'Start' : 'Stop'} time set successfully!`, 'success');
            await this.loadElectionStatus();
            
        } catch (error) {
            console.error(`Error setting ${method} time:`, error);
            this.showNotification(`Failed to set ${method} time. Please try again.`, 'error');
        } finally {
            this.showLoading(false);
        }
    }

    updateUI() {
        const connectBtn = document.getElementById('connectWallet');
        const walletAddress = document.getElementById('walletAddress');
        
        if (this.account) {
            connectBtn.textContent = 'Connected';
            connectBtn.style.background = '#48bb78';
            walletAddress.textContent = this.formatAddress(this.account);
            walletAddress.style.display = 'block';
        } else {
            connectBtn.textContent = 'Connect Wallet';
            connectBtn.style.background = '';
            walletAddress.style.display = 'none';
        }
    }

    handleAccountsChanged() {
        window.location.reload();
    }

    formatAddress(address) {
        if (!address) return '';
        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    }

    formatTimestamp(timestamp) {
        if (!timestamp || timestamp === '0') return 'Not set';
        return new Date(parseInt(timestamp) * 1000).toLocaleString();
    }

    showLoading(show) {
        const overlay = document.getElementById('loadingOverlay');
        overlay.style.display = show ? 'flex' : 'none';
    }

    showNotification(message, type = 'success') {
        const toast = document.getElementById('notificationToast');
        const toastMessage = document.getElementById('toastMessage');
        
        toastMessage.textContent = message;
        
        // Update toast styling based on type
        toast.className = `notification-toast ${type}`;
        if (type === 'error') {
            toast.style.background = '#f56565';
        } else {
            toast.style.background = '#48bb78';
        }
        
        toast.classList.add('show');
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 4000);
    }
}

// Initialize the DApp when the page loads
let electionApp;
document.addEventListener('DOMContentLoaded', () => {
    electionApp = new ElectionDApp();
});

// Helper function for debugging
window.electionApp = electionApp;
