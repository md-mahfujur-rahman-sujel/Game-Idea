// The long story, one letter per town, and two short stories for every crew member.
export const LETTERS = [
  ['From Grandma Marnie', 'My dear, the fruit stand is yours now. It leaks, it squeaks, and I have loved it for forty years. I once had a recipe book. I tore it up and hid the pages in the towns that needed them. Go and cook well, and people will hand them back to you.'],
  ['Page one: Patience', 'The baker in this town had your first page framed above her oven. It only says “Wait until it smells like home.” On the back is a stamp: PROPERTY OF BIG BATCH INC. Grandma never mentioned them.'],
  ['A letter with no name', '“Stop collecting. Some recipes were buried for a reason.” The paper smells of custard. Count Custard swears it was not him, then asks if you would like a pastry.'],
  ['Page two: Salt', 'Found inside an old till. “Everything sweet needs a little salt, including business partners.” There is a photograph too: Grandma, young, arm in arm with a woman in a very sharp suit.'],
  ['Big Batch opens next door', 'Grey vans, grey boxes, one grey soup. Their manager offers to buy your street. Your crew answers before you can, quite loudly.'],
  ['Page three: Sharing', '“Never cook for one table when you could push two together.” The sharp-suited woman is in the margin, drawn as a grumpy onion. Her name was Odette.'],
  ['Madame Glaze confesses', 'She knew them both. Marnie and Odette ran a single stand together. One wanted every town to have its own kitchen. The other wanted every town to have the same one.'],
  ['Page four: Mistakes', '“I should have written to her.” Four words and a stain that might be tea. You decide to keep this one in your coat.'],
  ['An invitation', 'It comes on heavy grey card. “Come and see what I built. Bring something warm. O.” The crew argue for a day about what to bring. They settle on peach cups.'],
  ['The last page', 'Odette keeps it in her desk. It is blank. “Marnie said the last recipe was whatever we made next,” she says. She eats two peach cups, then quietly asks for a third.'],
  ['Grandma’s reply', '“So she liked them! Good. The road has more towns than I ever had years, so I expect postcards. Odette is coming for Sunday lunch. Wish the soup luck.”'],
];
const POSTCARDS = [
  'Grandma and Odette have opened a stand together. They disagree about the awning.',
  'The first town named its fountain after you. It leaks, like the stand did.',
  'Big Batch Inc. now sells two soups. Odette calls it a revolution.',
  'A child in your last town has opened a lemonade stand and is already undercutting you.',
  'Grandma reports that Sunday lunch now needs three tables pushed together.',
  'Count Custard sends a pastry and, at last, an apology.',
  'Someone has painted your whole crew on the side of a barn. Otto’s ears are too big. He is delighted.',
];
export const letterFor = n => LETTERS[n] || ['A postcard from home', POSTCARDS[(n - LETTERS.length) % POSTCARDS.length]];

export const BOND_LEVELS = [3, 8];
export const BONDS = {
  mo: ['Mo has been digging at night. He shows you: a tunnel from the orchard to the kitchen, lit with jam jars. “So the peaches don’t get rained on,” he says.', 'Mo saw his first whole sunrise today. He had always gone back under before the end. He says it was “a bit much” and asks what time the next one is.'],
  pip: ['Pip keeps every cup that chips. There are sixty now, each with a tiny plant in it. “They still hold something,” she shrugs.', 'Pip sat down for four full minutes. The street stopped to watch. She says she was thinking of opening a tea room for people who find sitting difficult.'],
  bram: ['Bram hums to the dough. Asked why, he goes pink. His father hummed, and the bread always rose. He has never dared test it without.', 'Bram overslept, for the first time in his life. The crew baked for him. The buns were terrible. He ate six and had to go outside for a moment.'],
  fern: ['Fern talked a merchant down from forty to twelve, then slipped him the rest when he wasn’t looking. “It’s about the talking,” she says.', 'Fern has been sending money to the market where she grew up. She tells you the amount, then immediately offers to halve it if you keep quiet.'],
  suki: ['Suki’s calm has a secret: she counts to ten in five languages. During the lunch rush she sometimes reaches the fifth.', 'The freezer broke and Suki laughed until she cried. Then she fixed it with a hairpin. She says it was the best day she has had in years.'],
  otto: ['Otto keeps a tasting diary. Every entry says “very good”. Yesterday’s says “very good, but I was sad”. You ask. He wanted someone to.', 'Otto’s letter to his old family came back unopened. The crew all wrote him one instead. His diary entry for today is four pages long.'],
  wren: ['Wren’s songs about the specials have verses now. Customers order things just to hear how they end.', 'Wren was asked to sing at the grand theatre. She went, and came back the same night. “They don’t have a lunch rush,” she explains.'],
  hugo: ['Hugo has named every kettle. Gerald whistles flat, so Hugo moved him next to the window, where the birds can teach him.', 'Gerald the kettle finally cracked. Hugo turned him into a lamp. “Retired,” he corrects you. “He’s retired.”'],
  tilly: ['Tilly can tell a cheese’s village by its smell. She finds yours by smelling your coat, and gets it right to the street.', 'Tilly’s own cheese won second prize. She is furious. She has hung the ribbon where she can glare at it, and also see it all day.'],
  gus: ['Gus’s ice house has one shelf he won’t explain. It holds a single snowball, labelled with a year. He was seven.', 'Gus made a new snowball with the whole crew. It sits on the shelf beside the old one. He says the shelf was built for two all along.'],
  nell: ['Nell once left a wedding because the pie had a soggy bottom. It was her cousin’s. They have only just started speaking.', 'Nell’s cousin visited with a pie. Nell took a bite, went very quiet, and asked for the recipe. The crew is calling it a miracle.'],
  ivo: ['The storm story is true. Ivo shows you the scar, and the one stick of candy floss he saved, flat as paper.', 'A storm hit the street today. Ivo ran out, not in, and sold forty clouds of floss to people hiding under the awnings. He is still grinning.'],
};
export const RIVAL_LINES = {
  'Baron Bunsworth': ['“My buns have a crest. Do yours?”', '“Beaten! Fetch the smaller hat.”', '“The crest prevails.”'],
  'Madame Glaze': ['“Darling, everything shines beside me.”', '“You have dulled me. How refreshing.”', '“Shine takes practice, darling.”'],
  'The Fry Brothers': ['“Two of us, one pan!”', '“It was his fault.” “It was his!”', '“Did you see that? He dropped one and we still won!”'],
  'Count Custard': ['“I count everything. Mostly custards.”', '“One loss. Ah, ah... oh dear.”', '“One win! Two, if I count it again.”'],
  'Big Batch Inc.': ['“Our soup has been approved by nine managers.”', '“This outcome will be discussed in a meeting.”', '“Efficiency tastes like winning.”'],
  'Chef Vinaigre': ['“Your seasoning offends me already.”', '“Bitter. But balanced.”', '“Sharp, as always.”'],
  'Duchess Dumpling': ['“One does not sweat. One steams.”', '“One is steamed.”', '“One expected nothing less.”'],
};
