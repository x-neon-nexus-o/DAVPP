// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
contract Election{
    //defining candidate
    struct Candidate
    {
        bool supported;
        address id;
        uint voteCount;
        string candidateName;
    }
    event Registered(address candidateId, uint256 candidateNum, string candidateName);
    event Supported(address voter,address candidate);
    event Voted(address voter,address candidate);

    mapping (address => bool) public voters;
    mapping (uint => Candidate) public candidates;

    address ecadmin;

    uint public candidatesCount;
    uint256 public startTime;
    uint256 public stopTime;

    constructor(){
        ecadmin=msg.sender;
        startTime=block.timestamp;
        //stopTime=startTime+40 days;
    }
    modifier ecAdminOnly(){
        require(ecadmin==msg.sender,"Only EC admin can call this function");
        _;
    }
    function addCandidate(string memory _name) public payable {
        require(msg.value == 0.1 ether,"Appropriate ether not exists");
        candidatesCount++;
        candidates[candidatesCount]=Candidate(false,msg.sender,0,_name);
        emit Registered(msg.sender, candidatesCount, _name);
    }

    function supportCandidate(uint256 _candidateId) external{
        require(candidates[_candidateId].id != address(0x00),"Not registered");
        require(candidates[_candidateId].id != msg.sender,"Self support not allowed");
        require(candidates[_candidateId].supported==false,"Already supported");
        candidates[_candidateId].supported=true;
        emit Supported(msg.sender, candidates[_candidateId].id);

    }
    function setStop(uint256 num) external ecAdminOnly{
        require(num > block.timestamp && num > startTime,"Stop at later time");
        stopTime=num;
    }
    function setStart(uint256 num) external ecAdminOnly{
        require(num >= block.timestamp ,"Stop at earlier time");
        startTime=num;
    }
    function vote(uint256 _candidateId) public {
        require(block.timestamp > startTime, "Election not started");
        require(block.timestamp <= stopTime, "Election ended");
        require(voters[msg.sender]==false,"Already voted");
        require(candidates[_candidateId].id != address(0x00),"Not registered candidate");
        require(candidates[_candidateId].supported==true,"Not supported candidate");
        voters[msg.sender]=true;
        candidates[_candidateId].voteCount++;
        emit Voted(msg.sender, candidates[_candidateId].id);
    }
    function getResults() public view returns (Candidate memory candidate){
        require(block.timestamp>=stopTime,"Election yet to finish");
        uint256 c;
        uint max=0;
        for(uint256 i=0;i<=candidatesCount;i++){
            if(candidates[i].voteCount>max){
                max=candidates[i].voteCount;
                c=i;
            }
        }
        return candidates[c];
    
    }
    fallback() external payable {
        revert("Function not found or not supported");
    }

    receive() external payable {}
}