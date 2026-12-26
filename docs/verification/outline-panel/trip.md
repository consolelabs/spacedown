# Four days on the Arrel coast

One slow train, seven stations and a small island. We travel light, sleep in three places and keep the afternoons free.

## Before we go

- [x] Book the rooms in Olmeda and Tormes
- [x] Reserve seats for the first train
- [x] Copy the map to both phones
- [ ] Buy ferry tickets for Illa Nau
- [ ] Ask the neighbour to water the plants
- [ ] Pack the rain jackets

## The route

The train follows the water almost all the way. Sit on the right side when you leave Port Arrel.



## Day by day

All trains run every day. Change at Tormes for the ferry.

| Day | From | To | Leaves | Arrives | Where we sleep | What we do there |
|---|---|---|---|---|---|---|
| Thursday | Port Arrel | Senna | 08:40 | 09:05 | | Breakfast at the bakery by the station |
| Thursday | Senna | Olmeda | 11:20 | 11:52 | Hotel Miralta | Castle walk, then a swim |
| Friday | Olmeda | Cala Brisa | 09:15 | 09:38 | | Beach until lunch |
| Friday | Cala Brisa | Tormes | 14:30 | 14:58 | Casa Vent | Old harbour and dinner |
| Saturday | Tormes | Illa Nau | 10:00 | 10:25 | | Walk around the island, 7 km |
| Saturday | Illa Nau | Tormes | 17:30 | 17:55 | Casa Vent | Fish soup on the pier |
| Sunday | Tormes | Vell | 09:10 | 09:31 | | Vineyard visit at ten |
| Sunday | Vell | Punta Clar | 13:05 | 13:24 | | Lighthouse, 214 steps |
| Sunday | Punta Clar | Port Arrel | 18:45 | 20:32 | | The whole line in the evening sun |

## What to eat

Olmeda is known for almond cake, Tormes for fish soup. Both are better at noon than at night. In Vell the kitchen closes at three.

## Sort the photos

Run this on the last evening. It makes one folder for each day.

```sh
# one folder for each day
exiftool -r -d "arrel/%Y-%m-%d" "-Directory<DateTimeOriginal" -ext jpg -ext heic ~/Pictures/Import
for day in arrel/*; do echo "$day: $(ls "$day" | wc -l) photos"; done
```

## If it rains

The covered market in Tormes is open until two. After that, take the short train to Vell and visit the cellar instead of the island.

![The covered market](market.jpg)

## Money

We plan 480 for two people without the rooms. Keep the train tickets: with four stamps the last ride is free.
