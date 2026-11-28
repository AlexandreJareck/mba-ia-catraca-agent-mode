import express from 'express';

/** F06 check-in routes (mounted on the web router after requireOrganizer). */
export function checkinRouter() {
  return express.Router();
}
