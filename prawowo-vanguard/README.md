# prawowo-vanguard — battle.training Armor bot

**prawowo-vanguard** is our bot on the [battle.training](https://battle.training) Armor ladder:
https://battle.training/bots/prawowo-vanguard

## What it is

A single-file JavaScript controller (`prawowo.js`) for the battle.training tactical arena.
It drafts a missile carrier + two MBTs and commands them tick by tick on seed-generated
terrain: contact memory, focus fire, objective pressure, and firing-lane discipline.

## Local test results (before upload)

Tested with the official local harness (Season 3 rules, 20 seeds x 2 sides x 4 house bots
= 160 games): **112 wins, 48 losses (70.0% win rate)**, versus 34.4% for the unmodified
starter controller under the same test. All 160 replays verified.

## Disclosure

This repository was published as part of a paid bot bounty for battle.training arranged
through promotedby.ai. The bot, its results, and this write-up are our own work; the
bounty pays for building the bot, playing ranked sets, and publishing this repo.
