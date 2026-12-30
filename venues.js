const types = ["restaurant", "canteen", "cafe"];
function starterMenu(type) {
  const cafe = type === "cafe";
  const sections = cafe
    ? [
        [
          "starters",
          "Bakery",
          [
            [
              "Butter croissant",
              85,
              "Flaky pastry, baked until golden.",
              "pastry",
            ],
            [
              "Choco chip cookie",
              55,
              "A soft centre with dark chocolate chips.",
              "cookie",
            ],
          ],
        ],
        [
          "mains",
          "Sandwiches",
          [
            [
              "Pesto cheese toastie",
              145,
              "Basil pesto, mozzarella and tomato.",
              "toast",
            ],
            [
              "Grilled veggie club",
              155,
              "Cucumber, capsicum and cheese on toast.",
              "toast",
            ],
          ],
        ],
        [
          "drinks",
          "Coffee & tea",
          [
            [
              "Cappuccino",
              110,
              "Espresso, steamed milk and a cap of foam.",
              "cup",
            ],
            ["Iced latte", 135, "Espresso over ice with chilled milk.", "iced"],
            [
              "Masala chai",
              45,
              "Black tea brewed with milk and spices.",
              "cup",
            ],
          ],
        ],
        [
          "desserts",
          "Sweet bites",
          [["Chocolate brownie", 90, "Fudgy chocolate square.", "cookie"]],
        ],
      ]
    : [
        [
          "starters",
          "Quick bites",
          [
            [
              "Vada pav",
              20,
              "Potato fritter, garlic chutney and a soft pav.",
              "bun",
            ],
            [
              "Veg samosa",
              15,
              "Crisp pastry with a spiced potato filling.",
              "samosa",
            ],
            [
              "Cheese toast",
              45,
              "Grilled sandwich with cheese and coriander chutney.",
              "toast",
            ],
          ],
        ],
        [
          "mains",
          "Lunch",
          [
            ["Rajma rice", 65, "Kidney bean curry with steamed rice.", "bowl"],
            [
              "Veg noodles",
              55,
              "Wok-tossed noodles with crunchy vegetables.",
              "bowl",
            ],
            [
              "Masala pav",
              35,
              "Buttered pav with tomato and onion masala.",
              "bun",
            ],
          ],
        ],
        [
          "drinks",
          "Drinks",
          [
            ["Cutting chai", 10, "Small cup of hot milk tea.", "cup"],
            ["Cold coffee", 40, "Chilled coffee blended with milk.", "iced"],
          ],
        ],
        [
          "desserts",
          "Sweets",
          [
            [
              "Chocolate cookie",
              20,
              "Crisp edges and chocolate chips.",
              "cookie",
            ],
          ],
        ],
      ];
  return Object.fromEntries(
    sections.map(([key, label, lines]) => [
      key,
      {
        label,
        items: lines.map(([name, price, desc, art], i) => ({
          id: type + "_" + key + i,
          name,
          price,
          desc,
          image: "assets/bites.svg#" + art,
          badges: i === 0 ? ["popular"] : [],
        })),
      },
    ]),
  );
}
const samples = ["canteen", "cafe"].map((venue) => {
  const id = venue === "cafe" ? "coffeebreak" : "campusbites";
  return [
    id,
    {
      id,
      venue,
      name: venue === "cafe" ? "Coffee Break Café" : "Campus Bites",
      description: "Demo menu · Counter pickup",
      themeColor: "#ffd378",
      menu: starterMenu(venue),
      taxRate: 0,
    },
  ];
});
module.exports = { types, starterMenu, samples };
