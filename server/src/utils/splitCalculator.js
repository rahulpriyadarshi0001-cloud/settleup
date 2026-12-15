import AppError from "./AppError.js";

export const calculateEqualSplits = (amountPaise,participantIds) =>{
  if(!Array.isArray(participantIds) || participantIds.length === 0){
    throw new AppError("At Least one participant is required",400);
  }
  //ensure no dublicate user id in the same splits
  const uniqueIds = [...new Set(participantIds)];
  if(uniqueIds.length !== participantIds.length){
    throw new AppError("Duplicate participant Ids are not allowed",400);
  }

  const n = uniqueIds.length;
  const baseShare = Math.floor(amountPaise/n);
  const remainder = amountPaise % n;

  return uniqueIds.map((userId,index) => ({
    userId,
    owedPaise: index < remainder ? baseShare + 1 : baseShare,
  }));
};